"""Availability, lesson formats, and creating a booking.

Booking spends a Pass credit bought on the web. No price appears anywhere in
these responses -- see the architecture plan, section 6.
"""

from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, HTTPException, status

from app import catalog
from app.api.deps import CurrentUser, DbSession, OptionalUser, ReqLocale
from app.catalog import t
from app.core.i18n import Locale
from app.models import AvailabilitySlot, Lesson, Teacher, Thread
from app.schemas import CreateBookingIn, CreatedBooking, DaySlots, LessonType
from app.services import credits, events, pricing
from app.services import lessons as lesson_service

router = APIRouter(tags=["booking"])

_DAY_NAMES = {
    "fr": ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"],
    "en": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
}


def day_label(d: date, locale: Locale) -> str:
    return _DAY_NAMES[locale][d.weekday()].capitalize()


@router.get("/lesson-types", response_model=list[LessonType])
def list_lesson_types(locale: ReqLocale) -> list[LessonType]:
    return [
        LessonType(
            id=lt["id"],
            label=t(lt["label"], locale),
            duration=lt["duration"],
            note=t(lt["note"], locale),
        )
        for lt in catalog.LESSON_TYPES
    ]


@router.get("/teachers/{teacher_id}/availability", response_model=list[DaySlots])
def get_availability(
    teacher_id: str, db: DbSession, user: OptionalUser, locale: ReqLocale
) -> list[DaySlots]:
    """Free slots for the next fortnight, in the viewer's own timezone.

    A slot is stored as a wall-clock time in the teacher's zone, so 16:00 in
    Douala is listed as 10:00 for a learner in Montreal, and may fall on
    another day.
    """
    teacher = db.get(Teacher, teacher_id)
    if teacher is None or not teacher.is_listed:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Teacher not found")

    now = datetime.now(UTC)
    tz = user.timezone if user else teacher.user.timezone
    today = now.astimezone(lesson_service.teacher_zone(teacher)).date()
    rows = (
        db.query(AvailabilitySlot)
        .filter(
            AvailabilitySlot.teacher_id == teacher.id,
            AvailabilitySlot.state == "free",
            AvailabilitySlot.day >= today,
            AvailabilitySlot.day <= today + timedelta(days=14),
        )
        .all()
    )

    grouped: dict[date, list[str]] = {}
    for instant in sorted(lesson_service.slot_instant(teacher, slot) for slot in rows):
        if instant > now:
            local = instant.astimezone(ZoneInfo(tz))
            grouped.setdefault(local.date(), []).append(local.strftime("%H:%M"))

    return [
        DaySlots(day=day_label(day, locale), date=day.isoformat(), slots=times, tz=tz)
        for day, times in grouped.items()
    ]


def requested_instant(day: str, slot: str, tz: str) -> datetime:
    """The UTC instant of a slot picked from `get_availability`."""
    try:
        local = datetime.fromisoformat(f"{day}T{slot}").replace(tzinfo=ZoneInfo(tz))
    except (ValueError, ZoneInfoNotFoundError) as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid date or slot") from exc
    instant = local.astimezone(UTC)
    if instant <= datetime.now(UTC):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "That slot is in the past")
    return instant


@router.post("/bookings", response_model=CreatedBooking, status_code=status.HTTP_201_CREATED)
def create_booking(
    body: CreateBookingIn, db: DbSession, user: CurrentUser, locale: ReqLocale
) -> CreatedBooking:
    teacher = db.get(Teacher, body.teacherId)
    if teacher is None or not teacher.is_listed:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Teacher not found")

    lesson_type = next((lt for lt in catalog.LESSON_TYPES if lt["id"] == body.type), None)
    if lesson_type is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Unknown lesson type")

    if teacher.user_id == user.id:
        # Otherwise a teacher could turn a credit into a payout by themselves.
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You cannot book your own lessons")
    if lesson_service.are_blocked(db, user.id, teacher.user_id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You cannot book this teacher")

    starts_at = requested_instant(body.date, body.slot, body.tz or user.timezone)

    if not credits.spend(db, user):
        # The app must not offer a way to buy more, so this says what happened
        # and nothing else. Topping up is a web journey.
        raise HTTPException(status.HTTP_402_PAYMENT_REQUIRED, "No Pass credits remaining")
    if not lesson_service.claim_slot(db, teacher, starts_at):
        db.rollback()  # hands the credit back
        raise HTTPException(status.HTTP_409_CONFLICT, "That slot is no longer available")

    lesson = Lesson(
        teacher_id=teacher.id,
        student_id=user.id,
        topic_fr=t(lesson_type["label"], "fr"),
        topic_en=t(lesson_type["label"], "en"),
        starts_at=starts_at,
        duration_minutes=lesson_type["duration"],
        # A teacher who turned auto-accept off confirms each request.
        status="confirmed" if teacher.auto_accept else "pending",
        lesson_type_fr=t(lesson_type["label"], "fr"),
        lesson_type_en=t(lesson_type["label"], "en"),
    )
    db.add(lesson)
    db.flush()

    # Record what the teacher is owed. Held until the refund window closes.
    db.add(pricing.earning(lesson, pricing.lesson_gross(teacher.rate_xaf, lesson_type["id"])))

    # Booking opens a conversation if there isn't one already.
    existing = (
        db.query(Thread)
        .filter(Thread.teacher_id == teacher.id, Thread.student_id == user.id)
        .one_or_none()
    )
    if existing is None:
        db.add(Thread(teacher_id=teacher.id, student_id=user.id))

    facts = events.about(lesson)
    if lesson.status == "confirmed":
        events.emit(db, user.id, "booking_confirmed", person=teacher.name, **facts)
        events.emit(db, teacher.user_id, "booking_new", person=user.name, **facts)
    else:
        events.emit(db, teacher.user_id, "booking_request", person=user.name, **facts)

    db.commit()
    return CreatedBooking(id=lesson.id)
