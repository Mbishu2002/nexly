"""The teacher side: schedule, roster, resources, earnings and payouts.

Earnings are computed from LedgerEntry rather than stored, so the wallet can
never drift from the entries that justify it.
"""

from collections import Counter
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func

from app import catalog
from app.api.deps import CurrentTeacher, CurrentUser, DbSession, ReqLocale
from app.api.v1.routes.application import check_languages
from app.catalog import t
from app.core.config import settings
from app.core.i18n import Locale, pick, write
from app.core.ratelimit import limit
from app.models import (
    AvailabilitySlot,
    LearnerNote,
    LedgerEntry,
    Lesson,
    MediaAsset,
    Payout,
    PayoutAccount,
    Teacher,
    Thread,
    User,
)
from app.schemas import (
    Earnings,
    GroupIn,
    GroupSessionOut,
    Learner,
    LearnerAttachment,
    LearnerDetail,
    LearnerLessonRow,
    LearnerNoteIn,
    LessonMaterialIn,
    LessonRequest,
    LibraryMaterial,
    Movement,
    NextSession,
    PayoutAccountIn,
    PayoutIn,
    PayoutOut,
    Resource,
    RevenuePoint,
    RevenueSource,
    RosterFilter,
    Slot,
    SlotsIn,
    StatementMonth,
    TaughtLanguage,
    TeacherEdit,
    TeacherEditIn,
    TeacherProfile,
    TeacherSettings,
    Wallet,
    WeekDay,
)
from app.schemas import (
    PayoutAccount as PayoutAccountOut,
)
from app.services import events, groups, payouts, storage
from app.services import lessons as lesson_service

router = APIRouter(prefix="/me/teacher", tags=["teacher portal"])

_MONTHS = {
    "fr": ["janvier", "février", "mars", "avril", "mai", "juin", "juillet",
           "août", "septembre", "octobre", "novembre", "décembre"],
    "en": ["January", "February", "March", "April", "May", "June", "July",
           "August", "September", "October", "November", "December"],
}
_SHORT_DAYS = {
    "fr": ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"],
    "en": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
}


def _month_start(now: datetime) -> datetime:
    return now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)


@router.get("", response_model=TeacherProfile)
def get_teacher_profile(
    db: DbSession, teacher: CurrentTeacher, locale: ReqLocale
) -> TeacherProfile:
    now = datetime.now(UTC)
    today = now.astimezone(ZoneInfo(teacher.user.timezone)).date()

    lessons = db.query(Lesson).filter(Lesson.teacher_id == teacher.id)
    done = lessons.filter(Lesson.status == "completed").count()
    upcoming = lessons.filter(
        Lesson.starts_at >= now, Lesson.status.in_(("confirmed", "pending"))
    ).count()

    today_rows = [
        lesson
        for lesson in lessons.all()
        if lesson.status != "cancelled"
        and lesson.starts_at.astimezone(ZoneInfo(teacher.user.timezone)).date() == today
    ]

    minutes_this_month = (
        db.query(func.coalesce(func.sum(Lesson.duration_minutes), 0))
        .filter(
            Lesson.teacher_id == teacher.id,
            Lesson.status == "completed",
            Lesson.starts_at >= _month_start(now),
        )
        .scalar()
        or 0
    )

    learners = (
        db.query(func.count(func.distinct(Lesson.student_id)))
        .filter(Lesson.teacher_id == teacher.id, Lesson.capacity <= 1)
        .scalar()
        or 0
    )

    first_name = teacher.name.replace("Dr. ", "").split(" ")[0]
    return TeacherProfile(
        id=teacher.id,
        autoAccept=teacher.auto_accept,
        name=teacher.name,
        firstName=first_name,
        badge=pick(teacher, "badge", locale),
        status=("Vérifié" if locale == "fr" else "Verified")
        if teacher.is_verified
        else ("En attente" if locale == "fr" else "Pending"),
        rating=float(teacher.rating),
        reviews=teacher.reviews_count,
        hoursThisMonth=minutes_this_month // 60,
        sessionsToday=len(today_rows),
        sessionsDone=done,
        sessionsUpcoming=upcoming,
        learners=learners,
        avatar=teacher.photo,
        listed=teacher.is_listed,
        hidden=teacher.is_hidden,
    )


# --------------------------------------------------------------------------
# The public page, as its teacher edits it
# --------------------------------------------------------------------------


def _edit_view(teacher: Teacher, locale: Locale) -> TeacherEdit:
    level_of = {s.get("label_fr"): s for s in (teacher.skills or [])}
    keys = {fr: key for key, (fr, _) in catalog.FLUENCY.items()}

    def level(slug: str) -> str:
        skill = level_of.get(catalog.LANGUAGE_BY_SLUG[slug]["name"][0], {})
        return skill.get("level") or keys.get(skill.get("level_fr", ""), "fluent")

    return TeacherEdit(
        id=teacher.id,
        name=teacher.name,
        avatar=teacher.photo,
        headline=pick(teacher, "headline", locale),
        bio=pick(teacher, "bio", locale),
        credential=pick(teacher, "credential", locale),
        city=teacher.city,
        languages=[
            TaughtLanguage(slug=x, name=catalog.language_name(x, locale), level=level(x))
            for x in (teacher.languages or [])
            if x in catalog.LANGUAGE_BY_SLUG
        ],
        introVideo=teacher.intro_video,
        hidden=teacher.is_hidden,
        listed=teacher.is_listed,
    )


@router.get("/profile", response_model=TeacherEdit)
def get_public_profile(teacher: CurrentTeacher, locale: ReqLocale) -> TeacherEdit:
    return _edit_view(teacher, locale)


@router.patch("/profile", response_model=TeacherEdit)
def update_public_profile(
    body: TeacherEditIn, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale
) -> TeacherEdit:
    """Text is saved in the language the teacher is using Nexly in."""
    for field in ("headline", "bio", "credential"):
        value = getattr(body, field)
        if value is not None:
            write(teacher, field, value.strip(), locale)
    if body.city is not None:
        teacher.city = body.city.strip()
    if body.hidden is not None:
        teacher.is_hidden = body.hidden
    if body.languages is not None:
        check_languages(body.languages)
        catalogued = {lang["name"][0] for lang in catalog.LANGUAGES}
        slugs = [x.slug for x in body.languages]
        taught = {catalog.LANGUAGE_BY_SLUG[x]["name"][0] for x in slugs + (teacher.languages or [])
                  if x in catalog.LANGUAGE_BY_SLUG}
        # Languages they speak but do not teach stay on the page.
        others = [x for x in (teacher.skills or [])
                  if x.get("label_fr") not in taught or x.get("label_fr") not in catalogued]
        teacher.languages = slugs
        teacher.skills = [catalog.taught_skill(x.slug, x.level) for x in body.languages] + others
    if body.introVideoAssetId is not None:
        asset = db.get(MediaAsset, body.introVideoAssetId)
        if asset is None or asset.owner_id != teacher.user_id or asset.kind != "lesson_intro":
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Video not found")
        if asset.status not in {"uploaded", "processing", "ready"}:
            raise HTTPException(status.HTTP_409_CONFLICT, "Upload is not finished")
        teacher.intro_video_url = storage.video_ref(asset)
    db.commit()
    return _edit_view(teacher, locale)


@router.get("/next-session", response_model=NextSession | None)
def get_next_session(
    db: DbSession, teacher: CurrentTeacher, locale: ReqLocale
) -> NextSession | None:
    """The confirmed lesson under way or coming up; null when there is none."""
    now = datetime.now(UTC)
    coming = (
        db.query(Lesson)
        .filter(
            Lesson.teacher_id == teacher.id,
            Lesson.starts_at >= now - lesson_service.LONGEST_LESSON,
            Lesson.status == "confirmed",
        )
        .order_by(Lesson.starts_at)
        .all()
    )
    lesson = next((x for x in coming if not lesson_service.is_over(x, now)), None)
    if lesson is None:
        return None
    group = lesson.capacity > 1

    tz = ZoneInfo(teacher.user.timezone)
    completed = (
        db.query(Lesson)
        .filter(
            Lesson.teacher_id == teacher.id,
            Lesson.student_id == lesson.student_id,
            Lesson.status == "completed",
        )
        .count()
    )

    return NextSession(
        id=lesson.id,
        studentId="" if group else lesson.student_id,
        inMinutes=max(0, int((lesson.starts_at - now).total_seconds() // 60)),
        at=lesson.starts_at.astimezone(tz).strftime("%H:%M"),
        latency="",
        student="" if group else lesson.student.name,
        level=pick(lesson, "level", locale) or ("" if group else lesson.student.level),
        topic=pick(lesson, "topic", locale),
        kind="group" if group else "single",
        joinable=lesson_service.is_joinable(lesson, now),
        progress="" if group else (
            f"{completed} séance{'s' if completed > 1 else ''} terminée"
            f"{'s' if completed > 1 else ''}"
            if locale == "fr"
            else f"{completed} session{'s' if completed != 1 else ''} completed"
        ),
    )


@router.get("/week", response_model=list[WeekDay])
def get_week(
    db: DbSession,
    teacher: CurrentTeacher,
    locale: ReqLocale,
    start: str = Query(default="", description="Any ISO date in the week; defaults to today"),
) -> list[WeekDay]:
    tz = ZoneInfo(teacher.user.timezone)
    today = datetime.now(tz).date()
    try:
        within = date.fromisoformat(start) if start else today
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid date") from exc
    monday = within - timedelta(days=within.weekday())
    begins = datetime.combine(monday, time(), tzinfo=tz)

    lessons = Counter(
        at.astimezone(tz).date()
        for (at,) in db.query(Lesson.starts_at).filter(
            Lesson.teacher_id == teacher.id,
            Lesson.status != "cancelled",
            Lesson.starts_at >= begins.astimezone(UTC),
            Lesson.starts_at < (begins + timedelta(days=7)).astimezone(UTC),
        )
    )
    now = datetime.now(UTC)
    free = Counter(
        slot.day
        for slot in db.query(AvailabilitySlot).filter(
            AvailabilitySlot.teacher_id == teacher.id,
            AvailabilitySlot.state == "free",
            AvailabilitySlot.day >= monday,
            AvailabilitySlot.day < monday + timedelta(days=7),
        )
        if lesson_service.slot_instant(teacher, slot) > now
    )
    days = [monday + timedelta(days=i) for i in range(7)]
    return [
        WeekDay(
            day=_SHORT_DAYS[locale][day.weekday()],
            date=day.isoformat(),
            today=day == today,
            lessons=lessons[day],
            open=free[day],
        )
        for day in days
    ]


@router.get("/requests", response_model=list[LessonRequest])
def list_requests(
    db: DbSession, teacher: CurrentTeacher, locale: ReqLocale
) -> list[LessonRequest]:
    """Every booking waiting for an answer, on whatever day it falls."""
    tz = ZoneInfo(teacher.user.timezone)
    rows = (
        db.query(Lesson)
        .filter(
            Lesson.teacher_id == teacher.id,
            Lesson.status == "pending",
            Lesson.starts_at > datetime.now(UTC),
        )
        .order_by(Lesson.starts_at)
        .all()
    )
    return [
        LessonRequest(
            id=x.id,
            student=x.student.name,
            studentId=x.student_id,
            avatar=x.student.photo,
            topic=pick(x, "topic", locale),
            day=x.starts_at.astimezone(tz).date().isoformat(),
            clock=x.starts_at.astimezone(tz).strftime("%H:%M"),
            duration=x.duration_minutes,
        )
        for x in rows
    ]


@router.get("/slots", response_model=list[Slot])
def list_slots(
    db: DbSession,
    teacher: CurrentTeacher,
    locale: ReqLocale,
    day: str = Query(default="", description="ISO date; defaults to today"),
) -> list[Slot]:
    tz = ZoneInfo(teacher.user.timezone)
    try:
        target: date = date.fromisoformat(day) if day else datetime.now(tz).date()
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid date") from exc
    return _day_slots(db, teacher, target, locale)


@router.post("/slots", response_model=list[Slot], status_code=status.HTTP_201_CREATED)
def add_slots(body: SlotsIn, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale) -> list[Slot]:
    """Open bookable slots on one day, in the teacher's own timezone.

    Times that already have a slot are skipped, so re-sending is harmless.
    """
    tz = ZoneInfo(teacher.user.timezone)
    try:
        target = date.fromisoformat(body.day)
        starts = sorted({time.fromisoformat(t_) for t_ in body.times})
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid date or time") from exc

    now_local = datetime.now(tz)
    if any(datetime.combine(target, start, tzinfo=tz) <= now_local for start in starts):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Slots must be in the future")

    days = [target + timedelta(weeks=week) for week in range(body.repeatWeeks + 1)]
    existing = {
        (row.day, row.start_time)
        for row in db.query(AvailabilitySlot).filter(
            AvailabilitySlot.teacher_id == teacher.id, AvailabilitySlot.day.in_(days)
        )
    }
    db.add_all(
        AvailabilitySlot(teacher_id=teacher.id, day=day, start_time=start, state="free")
        for day in days
        for start in starts
        if (day, start) not in existing
    )
    db.commit()
    return _day_slots(db, teacher, target, locale)


@router.delete("/slots/{slot_id}", response_model=list[Slot])
def delete_slot(
    slot_id: str, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale
) -> list[Slot]:
    """Remove a time nobody has booked."""
    slot = _own_slot(db, teacher, slot_id)
    day = slot.day
    # Conditional, so a booking landing at the same moment wins.
    removed = (
        db.query(AvailabilitySlot)
        .filter(AvailabilitySlot.id == slot.id, AvailabilitySlot.state.in_(("free", "held")))
        .delete(synchronize_session=False)
    )
    if not removed:
        raise HTTPException(status.HTTP_409_CONFLICT, "This slot is already booked")
    db.commit()
    db.expire_all()
    return _day_slots(db, teacher, day, locale)


# --------------------------------------------------------------------------
# Group sessions
# --------------------------------------------------------------------------


@router.get("/groups", response_model=list[GroupSessionOut])
def list_own_groups(
    db: DbSession, teacher: CurrentTeacher, user: CurrentUser, locale: ReqLocale
) -> list[GroupSessionOut]:
    now = datetime.now(UTC)
    rows = (
        db.query(Lesson)
        .filter(
            Lesson.teacher_id == teacher.id,
            Lesson.capacity > 1,
            Lesson.status == "confirmed",
            Lesson.starts_at >= now - lesson_service.LONGEST_LESSON,
        )
        .order_by(Lesson.starts_at)
        .all()
    )
    return [
        groups.summary(db, x, user, locale) for x in rows if not lesson_service.is_over(x, now)
    ]


@router.post(
    "/groups",
    response_model=GroupSessionOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(limit("group-create", 20, 86400, by="user"))],
)
def create_group(
    body: GroupIn, db: DbSession, teacher: CurrentTeacher, user: CurrentUser, locale: ReqLocale
) -> GroupSessionOut:
    if not teacher.is_published:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your profile is not live yet")
    if body.capacity > settings.max_group_size:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "This group is too large")
    language = catalog.LANGUAGE_BY_SLUG.get(body.language)
    if language is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Unknown language")
    tz = ZoneInfo(teacher.user.timezone)
    try:
        starts_at = datetime.fromisoformat(f"{body.day}T{body.time}").replace(tzinfo=tz)
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid date or time") from exc
    starts_at = starts_at.astimezone(UTC)
    ends = starts_at + timedelta(minutes=body.duration)
    if starts_at <= datetime.now(UTC):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Slots must be in the future")

    # One create at a time per teacher, or two could overlap.
    db.query(Teacher.id).filter(Teacher.id == teacher.id).with_for_update().one()
    near = db.query(Lesson).filter(
        Lesson.teacher_id == teacher.id,
        Lesson.status.in_(("confirmed", "pending")),
        Lesson.starts_at < ends,
        Lesson.starts_at > starts_at - lesson_service.LONGEST_LESSON,
    )
    if any(lesson_service.ends_at(x) > starts_at for x in near):
        raise HTTPException(status.HTTP_409_CONFLICT, "You already teach at that time")
    # Nobody can book a one-to-one on top of it.
    for slot in db.query(AvailabilitySlot).filter(
        AvailabilitySlot.teacher_id == teacher.id,
        AvailabilitySlot.state == "free",
        AvailabilitySlot.day.between(
            starts_at.date() - timedelta(days=1), ends.date() + timedelta(days=1)
        ),
    ):
        at = lesson_service.slot_instant(teacher, slot)
        if at < ends and at + timedelta(minutes=50) > starts_at:
            slot.state = "held"

    topic, about = body.topic.strip(), body.description.strip()
    lesson = Lesson(
        teacher_id=teacher.id,
        # Placeholder owner: on a group session the roster is what counts.
        student_id=teacher.user_id,
        topic_fr=topic, topic_en=topic,
        description_fr=about, description_en=about,
        language_fr=language["name"][0], language_en=language["name"][1],
        level_fr=body.level.strip(), level_en=body.level.strip(),
        lesson_type_fr="Session de groupe", lesson_type_en="Group session",
        starts_at=starts_at,
        duration_minutes=body.duration,
        capacity=body.capacity,
        status="confirmed",
    )
    db.add(lesson)
    db.commit()
    return groups.summary(db, lesson, user, locale)


@router.post("/groups/{lesson_id}/cancel", status_code=status.HTTP_204_NO_CONTENT)
def cancel_group(lesson_id: str, db: DbSession, teacher: CurrentTeacher) -> None:
    lesson = db.get(Lesson, lesson_id)
    if lesson is None or lesson.teacher_id != teacher.id or lesson.capacity <= 1:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Group session not found")
    if lesson.starts_at <= datetime.now(UTC) or not groups.cancel(db, lesson):
        raise HTTPException(status.HTTP_409_CONFLICT, "This session can no longer be cancelled")
    db.commit()


@router.patch("/settings", response_model=TeacherSettings)
def update_teacher_settings(body: TeacherSettings, db: DbSession, teacher: CurrentTeacher) -> TeacherSettings:
    teacher.auto_accept = body.autoAccept
    db.commit()
    return TeacherSettings(autoAccept=teacher.auto_accept)


def _own_pending_lesson(db: DbSession, teacher: Teacher, lesson_id: str) -> Lesson:
    lesson = db.get(Lesson, lesson_id)
    if lesson is None or lesson.teacher_id != teacher.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lesson not found")
    if lesson.status != "pending":
        raise HTTPException(status.HTTP_409_CONFLICT, "This request was already answered")
    return lesson


def _lesson_day(lesson: Lesson, teacher: Teacher) -> date:
    return lesson.starts_at.astimezone(ZoneInfo(teacher.user.timezone)).date()


@router.post("/lessons/{lesson_id}/accept", response_model=list[Slot])
def accept_lesson(lesson_id: str, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale) -> list[Slot]:
    lesson = _own_pending_lesson(db, teacher, lesson_id)
    if lesson.starts_at <= datetime.now(UTC):
        raise HTTPException(status.HTTP_409_CONFLICT, "This request has expired")
    if not lesson_service.transition(db, lesson, ("pending",), "confirmed"):
        raise HTTPException(status.HTTP_409_CONFLICT, "This request was already answered")
    events.emit(
        db, lesson.student_id, "booking_accepted", person=teacher.name, **events.about(lesson)
    )
    db.commit()
    return _day_slots(db, teacher, _lesson_day(lesson, teacher), locale)


@router.post("/lessons/{lesson_id}/decline", response_model=list[Slot])
def decline_lesson(lesson_id: str, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale) -> list[Slot]:
    """Undo the booking: credit back to the learner, slot reopened, and the
    teacher's ledger entry reversed so it never reaches a payout."""
    lesson = _own_pending_lesson(db, teacher, lesson_id)
    if not lesson_service.cancel(db, lesson, allowed=("pending",)):
        raise HTTPException(status.HTTP_409_CONFLICT, "This request was already answered")
    events.emit(
        db, lesson.student_id, "booking_declined", person=teacher.name, **events.about(lesson)
    )
    db.commit()
    return _day_slots(db, teacher, _lesson_day(lesson, teacher), locale)


@router.post("/lessons/{lesson_id}/cancel", response_model=list[Slot])
def cancel_lesson(lesson_id: str, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale) -> list[Slot]:
    """The teacher cannot make it: the learner always gets the credit back."""
    lesson = db.get(Lesson, lesson_id)
    if lesson is None or lesson.teacher_id != teacher.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lesson not found")
    if lesson.starts_at <= datetime.now(UTC) or not lesson_service.cancel(
        db, lesson, allowed=("pending", "confirmed")
    ):
        raise HTTPException(status.HTTP_409_CONFLICT, "This lesson can no longer be cancelled")
    events.emit(
        db, lesson.student_id, "cancelled_by_teacher", person=teacher.name, **events.about(lesson)
    )
    db.commit()
    return _day_slots(db, teacher, _lesson_day(lesson, teacher), locale)


def _material_icon(content_type: str) -> str:
    return (
        "picture-as-pdf" if content_type == "application/pdf"
        else "image" if content_type.startswith("image/")
        else "headphones" if content_type.startswith("audio/")
        else "description"
    )


def _human_size(size_bytes: int) -> str:
    size_kb = max(1, size_bytes // 1024)
    return f"{size_kb / 1024:.1f} MB" if size_kb >= 1024 else f"{size_kb} KB"


@router.get("/materials", response_model=list[LibraryMaterial])
def list_materials(db: DbSession, teacher: CurrentTeacher) -> list[LibraryMaterial]:
    """The teacher's material library: every lesson file they have uploaded,
    newest first. Any of them can be attached to a lesson again with
    POST /lessons/{id}/materials, so a sheet is uploaded once and reused."""
    assets = (
        db.query(MediaAsset)
        .filter(
            MediaAsset.owner_id == teacher.user_id,
            MediaAsset.kind == "lesson_material",
            MediaAsset.status.in_(("uploaded", "processing", "ready")),
        )
        .order_by(MediaAsset.created_at.desc())
        .all()
    )
    used: dict[str, int] = {}
    for (materials,) in db.query(Lesson.materials).filter(Lesson.teacher_id == teacher.id):
        for m in materials or []:
            if m.get("asset_id"):
                used[m["asset_id"]] = used.get(m["asset_id"], 0) + 1
    return [
        LibraryMaterial(
            assetId=a.id,
            # Files uploaded before names were kept fall back to a neutral label.
            name=a.name or f"Document {a.id[:6]}",
            icon=_material_icon(a.content_type),
            meta=_human_size(a.size_bytes),
            usedIn=used.get(a.id, 0),
        )
        for a in assets
    ]


@router.post("/lessons/{lesson_id}/materials", response_model=list[Slot], status_code=201)
def add_lesson_material(
    lesson_id: str,
    body: LessonMaterialIn,
    db: DbSession,
    teacher: CurrentTeacher,
    locale: ReqLocale,
) -> list[Slot]:
    """Attach an uploaded file to one of the teacher's lessons. Its learners
    can then open it from the lesson screen."""
    lesson = db.get(Lesson, lesson_id)
    if lesson is None or lesson.teacher_id != teacher.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lesson not found")
    asset = db.get(MediaAsset, body.assetId)
    if asset is None or asset.owner_id != teacher.user_id or asset.kind != "lesson_material":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "File not found")
    if asset.status not in {"uploaded", "processing", "ready"}:
        raise HTTPException(status.HTTP_409_CONFLICT, "Upload is not finished")

    icon = _material_icon(asset.content_type)
    meta = _human_size(asset.size_bytes)
    label = body.label.strip()
    # Reassign: JSON columns do not track in-place mutation.
    lesson.materials = [
        *(lesson.materials or []),
        {
            "id": asset.id,
            "asset_id": asset.id,
            "label_fr": label,
            "label_en": label,
            "meta_fr": meta,
            "meta_en": meta,
            "icon": icon,
        },
    ]
    db.commit()
    return _day_slots(db, teacher, _lesson_day(lesson, teacher), locale)


def _own_slot(db: DbSession, teacher: Teacher, slot_id: str) -> AvailabilitySlot:
    slot = db.get(AvailabilitySlot, slot_id)
    if slot is None or slot.teacher_id != teacher.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Slot not found")
    return slot


@router.post("/slots/{slot_id}/block", response_model=list[Slot])
def block_slot(slot_id: str, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale) -> list[Slot]:
    """Take an open slot off the booking calendar. Booked slots cannot be
    blocked here; the lesson has to be rescheduled or cancelled instead."""
    slot = _own_slot(db, teacher, slot_id)
    if slot.state == "booked":
        raise HTTPException(status.HTTP_409_CONFLICT, "This slot is already booked")
    slot.state = "held"
    db.commit()
    return _day_slots(db, teacher, slot.day, locale)


@router.post("/slots/{slot_id}/unblock", response_model=list[Slot])
def unblock_slot(slot_id: str, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale) -> list[Slot]:
    slot = _own_slot(db, teacher, slot_id)
    if slot.state == "held":
        slot.state = "free"
        db.commit()
    return _day_slots(db, teacher, slot.day, locale)


def _day_slots(db: DbSession, teacher: Teacher, target: date, locale: Locale) -> list[Slot]:
    """One day of the teacher's calendar: every lesson, whether or not it came
    from a slot (group sessions do not), plus the slots nobody has taken."""
    tz = ZoneInfo(teacher.user.timezone)
    now = datetime.now(UTC)
    day_start = datetime.combine(target, time(), tzinfo=tz).astimezone(UTC)
    lessons = (
        db.query(Lesson)
        .filter(
            Lesson.teacher_id == teacher.id,
            Lesson.status != "cancelled",
            Lesson.starts_at >= day_start,
            Lesson.starts_at < day_start + timedelta(days=1),
        )
        .order_by(Lesson.starts_at)
        .all()
    )
    slots = {
        row.start_time.strftime("%H:%M"): row
        for row in db.query(AvailabilitySlot).filter(
            AvailabilitySlot.teacher_id == teacher.id, AvailabilitySlot.day == target
        )
    }

    out: list[Slot] = []
    next_marked = False
    for lesson in lessons:
        local = lesson.starts_at.astimezone(tz)
        start = local.strftime("%H:%M")
        slot = slots.pop(start, None)
        if lesson.status == "completed" or lesson_service.is_over(lesson, now):
            state = "done"
        elif lesson.status == "pending":
            state = "pending"
        elif not next_marked:
            state, next_marked = "next", True
        else:
            state = "booked"
        out.append(
            Slot(
                id=slot.id if slot else lesson.id,
                lessonId=lesson.id,
                start=start,
                end=(local + timedelta(minutes=lesson.duration_minutes)).strftime("%H:%M"),
                state=state,
                student=lesson.student.name if lesson.capacity <= 1 else None,
                studentMeta=pick(lesson, "level", locale),
                title=pick(lesson, "topic", locale),
                statusLabel=_slot_status_label(state, locale),
                studentId=lesson.student_id if lesson.capacity <= 1 else None,
                group=lesson.capacity > 1,
                seats=(
                    f"{len(groups.roster(db, lesson.id))}/{lesson.capacity}"
                    if lesson.capacity > 1
                    else None
                ),
            )
        )

    for start, row in slots.items():
        begins = datetime.combine(target, row.start_time, tzinfo=tz)
        # Nobody can book the past, and a "booked" slot whose lesson is gone
        # is not open either.
        if begins <= now or row.state not in ("free", "held"):
            continue
        state = "blocked" if row.state == "held" else "open"
        out.append(
            Slot(
                id=row.id,
                start=start,
                end=(begins + timedelta(minutes=50)).strftime("%H:%M"),
                state=state,
                title="Créneau libre" if locale == "fr" else "Open slot",
                statusLabel=_slot_status_label(state, locale),
            )
        )
    return sorted(out, key=lambda s: s.start)


def _slot_status_label(state: str, locale: Locale) -> str:
    labels = {
        "done": ("Terminé", "Done"),
        "next": ("Prochain", "Next"),
        "booked": ("Réservé", "Booked"),
        "open": ("Libre", "Open"),
        "blocked": ("Bloqué", "Blocked"),
        "pending": ("À confirmer", "To confirm"),
    }
    fr, en = labels.get(state, (state, state))
    return fr if locale == "fr" else en


@router.get("/learners/filters", response_model=list[RosterFilter])
def list_roster_filters(
    db: DbSession, teacher: CurrentTeacher, locale: ReqLocale
) -> list[RosterFilter]:
    # Declared before /learners/{...} style paths and before the list route's
    # query parsing so "filters" is never read as a learner id.
    statuses = _learner_statuses(db, teacher)
    counts = {key: sum(1 for s in statuses.values() if s == key) for key in
              ("active", "pending", "new", "inactive")}
    counts["all"] = len(statuses)
    return [
        RosterFilter(id=fid, label=t(label, locale), count=counts.get(fid, 0))
        for fid, label in catalog.ROSTER_FILTERS
    ]


def _learner_statuses(db: DbSession, teacher: Teacher) -> dict[str, str]:
    """Classify every learner this teacher has taught.

    Derived from lesson history rather than stored, so it cannot go stale.
    """
    now = datetime.now(UTC)
    # Group lessons carry the teacher as a placeholder owner; their learners
    # are LessonParticipant rows, not `student_id`, so leave them out here.
    rows = (
        db.query(Lesson)
        .filter(Lesson.teacher_id == teacher.id, Lesson.capacity <= 1)
        .all()
    )

    by_student: dict[str, list[Lesson]] = {}
    for lesson in rows:
        by_student.setdefault(lesson.student_id, []).append(lesson)

    statuses: dict[str, str] = {}
    for student_id, lessons in by_student.items():
        completed = [x for x in lessons if x.status == "completed"]
        upcoming = [x for x in lessons if x.starts_at >= now and x.status != "cancelled"]
        last = max((x.starts_at for x in completed), default=None)

        if not completed and upcoming:
            statuses[student_id] = "new"
        elif upcoming:
            statuses[student_id] = "active"
        elif last and (now - last) > timedelta(days=30):
            statuses[student_id] = "inactive"
        else:
            statuses[student_id] = "pending"
    return statuses


@router.get("/learners", response_model=list[Learner])
def list_learners(
    db: DbSession,
    teacher: CurrentTeacher,
    locale: ReqLocale,
    status_filter: str | None = Query(default=None, alias="status"),
    query: str | None = Query(default=None, alias="q"),
) -> list[Learner]:
    statuses = _learner_statuses(db, teacher)
    notes = {
        n.student_id: n
        for n in db.query(LearnerNote).filter(LearnerNote.teacher_id == teacher.id).all()
    }

    out: list[Learner] = []
    for student_id, state in statuses.items():
        student = db.get(User, student_id)
        if student is None:
            continue
        if status_filter and status_filter != "all" and state != status_filter:
            continue
        if query and query.lower() not in student.name.lower():
            continue
        out.append(
            _learner_row(db, teacher, student, state, notes.get(student_id), locale)
        )
    return out


def _teacher_lessons_with(db: DbSession, teacher: Teacher, student_id: str) -> list[Lesson]:
    return (
        db.query(Lesson)
        .filter(
            Lesson.teacher_id == teacher.id,
            Lesson.student_id == student_id,
            Lesson.capacity <= 1,
        )
        .order_by(Lesson.starts_at.desc())
        .all()
    )


def _learner_row(
    db: DbSession,
    teacher: Teacher,
    student: User,
    state: str,
    note: LearnerNote | None,
    locale: Locale,
) -> Learner:
    lessons = _teacher_lessons_with(db, teacher, student.id)
    completed = sum(1 for x in lessons if x.status == "completed")
    total = max(len(lessons), 1)

    return Learner(
        id=student.id,
        name=student.name,
        avatar=student.photo,
        course=pick(lessons[0], "topic", locale) if lessons else "",
        status=state,
        statusLabel=t(catalog.ROSTER_STATUS_LABELS[state], locale),
        progressLabel=(
            f"{completed}/{total} séances" if locale == "fr"
            else f"{completed}/{total} sessions"
        ),
        progress=completed / total,
        when=_last_seen(lessons, locale),
        whenIcon="schedule",
        note=note.body if note and note.body else None,
        noteKind=note.kind if note and note.body else None,
        attachment=(
            LearnerAttachment(**note.attachment) if note and note.attachment else None
        ),
    )


def _note_for(db: DbSession, teacher: Teacher, student_id: str) -> LearnerNote | None:
    return (
        db.query(LearnerNote)
        .filter(LearnerNote.teacher_id == teacher.id, LearnerNote.student_id == student_id)
        .one_or_none()
    )


def _taught_student(db: DbSession, teacher: Teacher, student_id: str) -> tuple[User, str]:
    """The learner, only if this teacher has a lesson with them.

    A teacher must not be able to read or annotate an arbitrary user by
    guessing an id, so "not yours" and "does not exist" are the same 404.
    """
    state = _learner_statuses(db, teacher).get(student_id)
    student = db.get(User, student_id) if state else None
    if student is None or state is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Learner not found")
    return student, state


def _learner_detail(
    db: DbSession, teacher: Teacher, student: User, state: str, locale: Locale
) -> LearnerDetail:
    lessons = _teacher_lessons_with(db, teacher, student.id)
    now = datetime.now(UTC)
    tz = ZoneInfo(teacher.user.timezone if teacher.user else "Africa/Douala")
    thread = (
        db.query(Thread)
        .filter(Thread.teacher_id == teacher.id, Thread.student_id == student.id)
        .first()
    )

    return LearnerDetail(
        learner=_learner_row(
            db, teacher, student, state, _note_for(db, teacher, student.id), locale
        ),
        level=student.level,
        lessonsCompleted=sum(1 for x in lessons if x.status == "completed"),
        lessonsUpcoming=sum(
            1 for x in lessons if x.starts_at >= now and x.status != "cancelled"
        ),
        lessons=[
            LearnerLessonRow(
                id=x.id,
                topic=pick(x, "topic", locale),
                date=x.starts_at.astimezone(tz).date().isoformat(),
                time=x.starts_at.astimezone(tz).strftime("%H:%M"),
                status=x.status,
            )
            for x in lessons[:20]
        ],
        threadId=thread.id if thread else None,
    )


@router.get("/learners/{student_id}", response_model=LearnerDetail)
def get_learner(
    student_id: str, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale
) -> LearnerDetail:
    student, state = _taught_student(db, teacher, student_id)
    return _learner_detail(db, teacher, student, state, locale)


@router.put("/learners/{student_id}/note", response_model=LearnerDetail)
def save_learner_note(
    student_id: str,
    body: LearnerNoteIn,
    db: DbSession,
    teacher: CurrentTeacher,
    locale: ReqLocale,
) -> LearnerDetail:
    """One note per learner, replaced on save. An empty body clears it."""
    student, state = _taught_student(db, teacher, student_id)
    note = _note_for(db, teacher, student.id)
    if note is None:
        note = LearnerNote(teacher_id=teacher.id, student_id=student.id)
        db.add(note)
    note.body = body.body.strip()
    note.kind = body.kind
    db.commit()
    return _learner_detail(db, teacher, student, state, locale)


def _last_seen(lessons: list[Lesson], locale: Locale) -> str:
    done = [x for x in lessons if x.status == "completed"]
    if not done:
        return "Jamais" if locale == "fr" else "Never"
    days = (datetime.now(UTC) - max(x.starts_at for x in done)).days
    if days == 0:
        return "Aujourd'hui" if locale == "fr" else "Today"
    if days == 1:
        return "Hier" if locale == "fr" else "Yesterday"
    return f"Il y a {days} jours" if locale == "fr" else f"{days} days ago"


@router.get("/resources", response_model=list[Resource])
def list_resources(locale: ReqLocale) -> list[Resource]:
    return [
        Resource(
            id=r["id"],
            icon=r["icon"],
            title=t(r["title"], locale),
            hint=t(r["hint"], locale),
        )
        for r in catalog.TEACHER_RESOURCES
    ]


@router.get("/earnings", response_model=Earnings)
def get_earnings(db: DbSession, teacher: CurrentTeacher, locale: ReqLocale) -> Earnings:
    now = datetime.now(UTC)
    entries = db.query(LedgerEntry).filter(LedgerEntry.teacher_id == teacher.id).all()

    available = sum(e.teacher_payable_xaf for e in entries if e.state == "payable")
    escrow = sum(e.teacher_payable_xaf for e in entries if e.state == "held")
    in_transit = sum(e.teacher_payable_xaf for e in entries if e.state == "paying")
    month_entries = [e for e in entries if e.created_at >= _month_start(now)]
    month_total = sum(e.teacher_payable_xaf for e in month_entries)

    # Last 7 days of earnings, oldest first -- a single-series bar chart.
    weekly: list[RevenuePoint] = []
    for offset in range(6, -1, -1):
        day = (now - timedelta(days=offset)).date()
        value = sum(
            e.teacher_payable_xaf for e in entries if e.created_at.date() == day
        )
        weekly.append(RevenuePoint(label=_SHORT_DAYS[locale][day.weekday()], value=value))

    accounts = _accounts(db, teacher)

    return Earnings(
        wallet=Wallet(
            available=available,
            escrow=escrow,
            inTransit=in_transit,
            monthTotal=month_total,
            sessionsCompleted=len([e for e in month_entries if e.lesson_id]),
            nextAutoPayout=(now + timedelta(days=(4 - now.weekday()) % 7)).date().isoformat(),
            monthLabel=_MONTHS[locale][now.month - 1].capitalize(),
            trend="",
        ),
        accounts=[_account_out(a) for a in accounts],
        weekly=weekly,
        sources=[
            RevenueSource(
                id="lessons",
                label="Leçons 1:1" if locale == "fr" else "1:1 lessons",
                share=1.0,
                amount=month_total,
            )
        ],
        movements=_movements(db, teacher, entries, locale)[:10],
    )


@router.get("/movements", response_model=list[Movement])
def list_movements(db: DbSession, teacher: CurrentTeacher, locale: ReqLocale) -> list[Movement]:
    entries = db.query(LedgerEntry).filter(LedgerEntry.teacher_id == teacher.id).all()
    return _movements(db, teacher, entries, locale)[:300]


@router.get("/statements", response_model=list[StatementMonth])
def list_statement_months(
    db: DbSession, teacher: CurrentTeacher, locale: ReqLocale
) -> list[StatementMonth]:
    """The months with earnings, newest first. Each has a PDF statement."""
    totals: dict[str, list[int]] = {}
    for e in db.query(LedgerEntry).filter(
        LedgerEntry.teacher_id == teacher.id, LedgerEntry.state != "reversed"
    ):
        totals.setdefault(e.created_at.strftime("%Y-%m"), []).append(e.teacher_payable_xaf)
    return [
        StatementMonth(
            month=month,
            label=f"{_MONTHS[locale][int(month[5:]) - 1].capitalize()} {month[:4]}",
            total=sum(amounts),
            sessions=len(amounts),
        )
        for month, amounts in sorted(totals.items(), reverse=True)
    ]


_MOVEMENT_STATES = {
    "held": ("En attente", "On hold"),
    "payable": ("Disponible", "Available"),
    "paying": ("Retrait en cours", "Being withdrawn"),
    "paid": ("Versé", "Paid out"),
    "requested": ("Demandé", "Requested"),
    "processing": ("En cours", "In progress"),
    "failed": ("Échoué", "Failed"),
}


def _movements(
    db: DbSession, teacher: Teacher, entries: list[LedgerEntry], locale: Locale
) -> list[Movement]:
    """The latest money in and out. Reversed earnings are left out: that
    lesson was cancelled and refunded, so nothing was ever earned."""

    def state(value: str) -> str:
        return t(_MOVEMENT_STATES.get(value, (value, value)), locale)

    taught = {
        x.id: x
        for x in db.query(Lesson).filter(
            Lesson.id.in_({e.lesson_id for e in entries if e.lesson_id})
        )
    }

    def title(entry: LedgerEntry) -> str:
        lesson = taught.get(entry.lesson_id or "")
        if lesson is None:
            return "Leçon" if locale == "fr" else "Lesson"
        return lesson.student.name if lesson.capacity <= 1 else pick(lesson, "topic", locale)

    rows = [
        (e.created_at, Movement(
            id=e.id,
            icon="payments",
            title=title(e),
            meta=e.created_at.date().isoformat(),
            amount=e.teacher_payable_xaf,
            state=state(e.state),
        ))
        for e in entries
        if e.state != "reversed"
    ] + [
        (p.created_at, Movement(
            id=p.id,
            icon="north-east",
            title="Retrait" if locale == "fr" else "Withdrawal",
            meta=p.created_at.date().isoformat(),
            amount=-p.amount_xaf,
            state=state(p.status),
        ))
        for p in db.query(Payout).filter(Payout.teacher_id == teacher.id)
    ]
    return [m for _, m in sorted(rows, key=lambda r: r[0], reverse=True)]


def _accounts(db: DbSession, teacher: Teacher) -> list[PayoutAccount]:
    return (
        db.query(PayoutAccount)
        .filter(PayoutAccount.teacher_id == teacher.id)
        .order_by(PayoutAccount.is_default.desc(), PayoutAccount.created_at)
        .all()
    )


def _account_out(a: PayoutAccount) -> PayoutAccountOut:
    ready = payouts.account_ready_at(a)
    return PayoutAccountOut(
        id=a.id,
        initial=a.label[:1].upper(),
        name=a.label,
        tag=a.provider,
        masked=a.masked_number,
        verified=a.is_verified,
        isDefault=a.is_default,
        availableFrom=ready.isoformat() if ready > datetime.now(UTC) else None,
        needsReAdd=not a.number_encrypted,
    )


@router.post(
    "/payout-accounts",
    response_model=list[PayoutAccountOut],
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(limit("payout-account", 5, 86400, by="user"))],
)
async def add_payout_account(
    body: PayoutAccountIn, db: DbSession, teacher: CurrentTeacher, user: CurrentUser
) -> list[PayoutAccountOut]:
    """Add a mobile-money number to be paid on.

    Usable after `payout_new_account_hold_hours`, and the teacher is emailed
    straight away: if someone else added it, they have that long to react.
    """
    try:
        number = payouts.normalize_number(body.number)
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc

    existing = _accounts(db, teacher)
    for a in existing:
        if payouts.decrypt_number(a.number_encrypted) == number and a.provider == body.provider:
            raise HTTPException(status.HTTP_409_CONFLICT, "This number is already added")
    if len(existing) >= 5:
        raise HTTPException(status.HTTP_409_CONFLICT, "Remove an account before adding another")

    account = PayoutAccount(
        teacher_id=teacher.id,
        provider=body.provider,
        label=body.label.strip() or payouts.LABEL[body.provider],
        masked_number=payouts.mask(number),
        number_encrypted=payouts.encrypt_number(number),
        # The number's format is checked here and its owner by Fapshi on the
        # first payout; the hold window covers the gap.
        is_verified=True,
        is_default=not any(a.is_default for a in existing),
    )
    db.add(account)
    db.commit()

    from app.services import notify

    await notify.send_email(
        to=user.email,
        subject="A payout account was added to your Nexly account",
        html=(
            f"<p>Hi {user.name},</p>"
            f"<p>{account.label} {account.masked_number} was added as a payout account. "
            f"It can receive money from "
            f"{payouts.account_ready_at(account).strftime('%Y-%m-%d %H:%M UTC')}.</p>"
            "<p>If this was not you, remove it in the app and change your password.</p>"
        ),
    )
    return [_account_out(a) for a in _accounts(db, teacher)]


@router.delete("/payout-accounts/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_payout_account(account_id: str, db: DbSession, teacher: CurrentTeacher) -> None:
    account = db.get(PayoutAccount, account_id)
    if account is None or account.teacher_id != teacher.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Payout account not found")
    in_flight = (
        db.query(Payout.id)
        .filter(Payout.account_id == account.id, Payout.status.in_(("requested", "processing")))
        .first()
    )
    if in_flight:
        raise HTTPException(status.HTTP_409_CONFLICT, "A payout to this account is in progress")

    was_default = account.is_default
    db.delete(account)
    db.flush()
    if was_default:
        nxt = next(iter(_accounts(db, teacher)), None)
        if nxt is not None:
            nxt.is_default = True
    db.commit()


@router.post("/payout-accounts/{account_id}/default", response_model=list[PayoutAccountOut])
def make_default_payout_account(
    account_id: str, db: DbSession, teacher: CurrentTeacher
) -> list[PayoutAccountOut]:
    """The account the Friday automatic payout goes to."""
    accounts = _accounts(db, teacher)
    if not any(a.id == account_id for a in accounts):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Payout account not found")
    for a in accounts:
        a.is_default = a.id == account_id
    db.commit()
    return [_account_out(a) for a in _accounts(db, teacher)]


@router.post(
    "/payouts",
    response_model=PayoutOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(limit("payout", 10, 3600, by="user"))],
)
async def request_payout(body: PayoutIn, db: DbSession, teacher: CurrentTeacher) -> PayoutOut:
    """Withdraw settled earnings now, through Fapshi.

    Money going out to the teacher, not a purchase, so this is fine on a mobile
    route -- it offers the user nothing to buy. Pays whole sessions only, up
    to the amount asked; the response says what was actually sent.
    """
    account = db.get(PayoutAccount, body.accountId)
    if account is None or account.teacher_id != teacher.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Payout account not found")
    problem = payouts.account_problem(account)
    if problem:
        raise HTTPException(status.HTTP_409_CONFLICT, problem)
    if body.amount < settings.payout_min_xaf or body.amount > settings.payout_max_xaf:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"Payouts are between {settings.payout_min_xaf} and {settings.payout_max_xaf} XAF",
        )

    available = sum(
        e.teacher_payable_xaf
        for e in db.query(LedgerEntry).filter(
            LedgerEntry.teacher_id == teacher.id,
            LedgerEntry.state == "payable",
            LedgerEntry.payout_id.is_(None),
        )
    )
    if body.amount > available:
        raise HTTPException(status.HTTP_409_CONFLICT, "Amount exceeds available balance")

    payout = payouts.claim(db, teacher=teacher, account=account, cap_xaf=body.amount)
    if payout is None:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "The amount is smaller than one session's earnings"
        )
    db.commit()

    try:
        from app.worker import enqueue

        await enqueue("disburse_payout", payout_id=payout.id)
    except Exception:
        # Redis down: the payout stays "requested" and the Friday run or an
        # admin can send it. The entries are already set aside.
        pass
    return PayoutOut(
        ref=f"WD-{payout.id[:8].upper()}", amount=payout.amount_xaf, status=payout.status
    )
