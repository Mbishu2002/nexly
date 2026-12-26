from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Query, status

from sqlalchemy import or_, select

from app.api.deps import CurrentUser, DbSession, ReqLocale
from app.api.v1.routes.booking import requested_instant
from app.core.i18n import Locale, pick
from app.models import Lesson as LessonRow
from app.models import LessonParticipant, User
from app.schemas import (
    CancelledLesson,
    CreatedBooking,
    Lesson,
    LessonDetail,
    LessonMaterial,
    MoveLessonIn,
)
from app.services import lessons as lesson_service
from app.services.lessons import FREE_CHANGE_WINDOW, JOIN_WINDOW, LONGEST_LESSON

router = APIRouter(prefix="/me/lessons", tags=["lessons"])

_POLICY = {
    "fr": (
        "Annulation gratuite jusqu'à 4 h avant le début. "
        "Au-delà, le crédit Pass est décompté."
    ),
    "en": (
        "Free cancellation up to 4 h before the start. "
        "After that, the Pass credit is used."
    ),
}


def _local(dt: datetime, tz: str) -> datetime:
    return dt.astimezone(ZoneInfo(tz))


def _humanise_date(when: datetime, tz: str, locale: Locale) -> str:
    """'Today' / 'Thursday 25 Sept', in the viewer's own timezone."""
    local = _local(when, tz)
    today = datetime.now(ZoneInfo(tz)).date()
    delta = (local.date() - today).days

    if delta == 0:
        return "Aujourd'hui" if locale == "fr" else "Today"
    if delta == 1:
        return "Demain" if locale == "fr" else "Tomorrow"

    if locale == "fr":
        days = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]
        months = [
            "janv.", "févr.", "mars", "avr.", "mai", "juin",
            "juil.", "août", "sept.", "oct.", "nov.", "déc.",
        ]
        return f"{days[local.weekday()].capitalize()} {local.day} {months[local.month - 1]}"

    # Build this by hand rather than with "%-d": that is a glibc extension and
    # raises ValueError on Windows.
    return f"{local.strftime('%A')} {local.day} {local.strftime('%b')}"


def _countdown(when: datetime, tz: str, locale: Locale) -> str:
    delta = when - datetime.now(UTC)
    if delta <= timedelta(0):
        return ""
    if delta <= JOIN_WINDOW:
        return "Commence bientôt" if locale == "fr" else "Starting soon"
    days = delta.days
    if days >= 1:
        return f"Dans {days} jour{'s' if days > 1 else ''}" if locale == "fr" else (
            f"In {days} day{'s' if days > 1 else ''}"
        )
    hours = max(1, delta.seconds // 3600)
    return f"Dans {hours} h" if locale == "fr" else f"In {hours} h"


def _mine(user: User):
    """Lessons this learner takes: their one-to-ones, and group seats they hold.

    A group's own `student_id` is its teacher, as a placeholder.
    """
    seats = select(LessonParticipant.lesson_id).where(
        LessonParticipant.user_id == user.id,
        LessonParticipant.state.in_(("booked", "attended")),
    )
    return or_(
        (LessonRow.capacity <= 1) & (LessonRow.student_id == user.id),
        (LessonRow.capacity > 1) & LessonRow.id.in_(seats),
    )


def _own_lesson(db: DbSession, user: User, lesson_id: str) -> LessonRow:
    lesson = db.query(LessonRow).filter(LessonRow.id == lesson_id, _mine(user)).one_or_none()
    if lesson is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lesson not found")
    return lesson


@router.get("", response_model=list[Lesson])
def list_lessons(
    db: DbSession,
    user: CurrentUser,
    locale: ReqLocale,
    status_filter: str = Query(default="upcoming", alias="status"),
) -> list[Lesson]:
    """`upcoming` (soonest first, kept until the lesson ends), `past` (newest
    first), `all`, or one exact status."""
    now = datetime.now(UTC)
    stmt = db.query(LessonRow).filter(_mine(user))
    open_states = ("confirmed", "pending")

    if status_filter == "upcoming":
        stmt = stmt.filter(
            LessonRow.starts_at >= now - LONGEST_LESSON, LessonRow.status.in_(open_states)
        )
    elif status_filter == "past":
        stmt = stmt.filter(or_(LessonRow.starts_at < now, LessonRow.status == "cancelled"))
    elif status_filter != "all":
        stmt = stmt.filter(LessonRow.status == status_filter)

    rows = stmt.order_by(LessonRow.starts_at).all()
    if status_filter == "upcoming":
        rows = [r for r in rows if not lesson_service.is_over(r, now)]
    elif status_filter == "past":
        rows = [
            r for r in reversed(rows)
            if r.status not in open_states or lesson_service.is_over(r, now)
        ]
    tz = user.timezone

    return [
        Lesson(
            id=r.id,
            teacher=r.teacher.name,
            teacherId=r.teacher_id,
            avatar=r.teacher.avatar_url,
            topic=pick(r, "topic", locale),
            date=_humanise_date(r.starts_at, tz, locale),
            time=_local(r.starts_at, tz).strftime("%H:%M"),
            tz=tz,
            duration=r.duration_minutes,
            status=r.status,
            statusLabel=_status_label(r.status, locale),
            kind=_kind(r),
            joinable=lesson_service.is_joinable(r, now),
        )
        for r in rows
    ]


def _kind(lesson: LessonRow) -> str:
    return "group" if lesson.capacity > 1 else "single"


def _is_changeable(lesson: LessonRow) -> bool:
    return (
        lesson.capacity <= 1
        and lesson.status in ("confirmed", "pending")
        and lesson.starts_at - datetime.now(UTC) >= FREE_CHANGE_WINDOW
    )


@router.post("/{lesson_id}/cancel", response_model=CancelledLesson)
def cancel_lesson(lesson_id: str, db: DbSession, user: CurrentUser) -> CancelledLesson:
    """Cancel a one-to-one lesson that has not started. The credit comes back
    up to four hours before; later than that it is used, as the policy says.
    A request the teacher never confirmed is always refunded."""
    lesson = _own_lesson(db, user, lesson_id)
    if lesson.capacity > 1:
        raise HTTPException(status.HTTP_409_CONFLICT, "Leave a group session instead")
    if lesson.status == "confirmed" and lesson.starts_at <= datetime.now(UTC):
        raise HTTPException(status.HTTP_409_CONFLICT, "This lesson has already started")

    was = lesson.status
    refund = was == "pending" or _is_changeable(lesson)
    if was not in ("pending", "confirmed") or not lesson_service.cancel(
        db, lesson, allowed=(was,), refund=refund
    ):
        raise HTTPException(status.HTTP_409_CONFLICT, "This lesson can no longer be cancelled")
    db.commit()
    return CancelledLesson(refunded=refund)


@router.post("/{lesson_id}/move", response_model=CreatedBooking)
def move_lesson(
    lesson_id: str, body: MoveLessonIn, db: DbSession, user: CurrentUser
) -> CreatedBooking:
    """Move a lesson to another free slot of the same teacher. The credit and
    the teacher's earning follow the lesson; nothing is spent or refunded."""
    lesson = _own_lesson(db, user, lesson_id)
    # One move at a time, or two could each claim a slot for this lesson.
    db.query(LessonRow.id).filter(LessonRow.id == lesson.id).with_for_update().one()
    db.refresh(lesson)
    if not _is_changeable(lesson):
        raise HTTPException(status.HTTP_409_CONFLICT, "This lesson can no longer be moved")

    starts_at = requested_instant(body.date, body.slot, body.tz or user.timezone)
    if not lesson_service.claim_slot(db, lesson.teacher, starts_at):
        raise HTTPException(status.HTTP_409_CONFLICT, "That slot is no longer available")
    lesson_service.free_slot(db, lesson.teacher, lesson.starts_at)
    lesson.starts_at = starts_at
    lesson.status = "confirmed" if lesson.teacher.auto_accept else "pending"
    db.commit()
    return CreatedBooking(id=lesson.id)


@router.get("/{lesson_id}", response_model=LessonDetail)
def get_lesson(
    lesson_id: str, db: DbSession, user: CurrentUser, locale: ReqLocale
) -> LessonDetail:
    r = _own_lesson(db, user, lesson_id)

    tz = user.timezone
    start = _local(r.starts_at, tz)
    end = start + timedelta(minutes=r.duration_minutes)
    objectives = r.objectives_fr if locale == "fr" else r.objectives_en

    return LessonDetail(
        id=r.id,
        topic=pick(r, "topic", locale),
        cover=r.cover_url,
        teacher=r.teacher.name,
        teacherId=r.teacher_id,
        avatar=r.teacher.avatar_url,
        teacherHeadline=pick(r.teacher, "headline", locale),
        date=_humanise_date(r.starts_at, tz, locale),
        time=start.strftime("%H:%M"),
        endTime=end.strftime("%H:%M"),
        tz=tz,
        duration=r.duration_minutes,
        status=r.status,
        statusLabel=_status_label(r.status, locale),
        language=pick(r, "language", locale),
        level=pick(r, "level", locale),
        lessonType=pick(r, "lesson_type", locale),
        joinable=lesson_service.is_joinable(r),
        kind=_kind(r),
        changeable=_is_changeable(r),
        countdown=_countdown(r.starts_at, tz, locale),
        objectives=list(objectives or []),
        materials=[
            LessonMaterial(
                id=m["id"],
                label=m.get(f"label_{locale}", ""),
                meta=m.get(f"meta_{locale}", ""),
                icon=m.get("icon", "description"),
                assetId=m.get("asset_id"),
            )
            for m in (r.materials or [])
        ],
        teacherNote=pick(r, "teacher_note", locale),
        policy=_POLICY[locale],
    )


def _status_label(status_value: str, locale: Locale) -> str:
    labels = {
        "confirmed": ("Confirmée", "Confirmed"),
        "pending": ("En attente", "Pending"),
        "completed": ("Terminée", "Completed"),
        "cancelled": ("Annulée", "Cancelled"),
    }
    fr, en = labels.get(status_value, (status_value, status_value))
    return fr if locale == "fr" else en


__all__ = ["router", "User"]
