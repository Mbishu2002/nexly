"""Lesson state changes, and the credit, slot and ledger moves behind them.

Every transition is a conditional UPDATE on the lesson's current status, so
only one request can ever win it. Whoever wins does the money side once;
everyone else gets False and must change nothing.

Nothing here commits.
"""

from __future__ import annotations

from collections.abc import Iterable
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import or_, update
from sqlalchemy.orm import Session

from app.models import AvailabilitySlot, Block, LedgerEntry, Lesson, LessonParticipant, Teacher
from app.services import credits, pricing

# The classroom opens shortly before the start and closes shortly after the end.
JOIN_WINDOW = timedelta(minutes=10)
CLOSE_GRACE = timedelta(minutes=15)
# A learner can cancel or move a lesson for free until this long before it.
FREE_CHANGE_WINDOW = timedelta(hours=4)
# Long enough to cover any lesson; used to pre-filter in SQL before `is_over`.
LONGEST_LESSON = timedelta(hours=4)


def ends_at(lesson: Lesson) -> datetime:
    return lesson.starts_at + timedelta(minutes=lesson.duration_minutes)


def is_over(lesson: Lesson, now: datetime | None = None) -> bool:
    return (now or datetime.now(UTC)) >= ends_at(lesson) + CLOSE_GRACE


def is_joinable(lesson: Lesson, now: datetime | None = None) -> bool:
    now = now or datetime.now(UTC)
    return (
        lesson.status == "confirmed"
        and lesson.starts_at - now <= JOIN_WINDOW
        and not is_over(lesson, now)
    )


def teacher_zone(teacher: Teacher) -> ZoneInfo:
    return ZoneInfo(teacher.user.timezone)


def are_blocked(db: Session, a: str, b: str) -> bool:
    """Whether either person has blocked the other."""
    return (
        db.query(Block.id)
        .filter(
            or_(
                (Block.blocker_id == a) & (Block.blocked_id == b),
                (Block.blocker_id == b) & (Block.blocked_id == a),
            )
        )
        .first()
        is not None
    )


# --------------------------------------------------------------------------
# Slots
# --------------------------------------------------------------------------


def slot_key(teacher: Teacher, starts_at: datetime) -> tuple[date, time]:
    """Slots are kept as wall-clock times in the teacher's own zone."""
    local = starts_at.astimezone(teacher_zone(teacher))
    return local.date(), local.time().replace(tzinfo=None)


def slot_instant(teacher: Teacher, slot: AvailabilitySlot) -> datetime:
    return datetime.combine(slot.day, slot.start_time, tzinfo=teacher_zone(teacher)).astimezone(UTC)


def next_free(db: Session, teachers: Iterable[Teacher]) -> dict[str, datetime]:
    """Each teacher's first bookable slot in the coming fortnight. One query
    for the whole list; teachers with nothing free are absent."""
    by_id = {t.id: t for t in teachers}
    now = datetime.now(UTC)
    # A day either side: the slot's date is in the teacher's zone.
    slots = (
        db.query(AvailabilitySlot)
        .filter(
            AvailabilitySlot.teacher_id.in_(by_id),
            AvailabilitySlot.state == "free",
            AvailabilitySlot.day >= now.date() - timedelta(days=1),
            AvailabilitySlot.day <= now.date() + timedelta(days=14),
        )
        .all()
    )
    found: dict[str, datetime] = {}
    for slot in slots:
        at = slot_instant(by_id[slot.teacher_id], slot)
        if at > now and (slot.teacher_id not in found or at < found[slot.teacher_id]):
            found[slot.teacher_id] = at
    return found


def _move_slot(db: Session, teacher: Teacher, starts_at: datetime, old: str, new: str) -> bool:
    day, start = slot_key(teacher, starts_at)
    result = db.execute(
        update(AvailabilitySlot)
        .where(
            AvailabilitySlot.teacher_id == teacher.id,
            AvailabilitySlot.day == day,
            AvailabilitySlot.start_time == start,
            AvailabilitySlot.state == old,
        )
        .values(state=new)
        .execution_options(synchronize_session="fetch")
    )
    return result.rowcount == 1


def claim_slot(db: Session, teacher: Teacher, starts_at: datetime) -> bool:
    """Book the free slot at this instant. False if someone else has it."""
    return _move_slot(db, teacher, starts_at, "free", "booked")


def free_slot(db: Session, teacher: Teacher, starts_at: datetime) -> None:
    _move_slot(db, teacher, starts_at, "booked", "free")


# --------------------------------------------------------------------------
# Transitions
# --------------------------------------------------------------------------


def transition(db: Session, lesson: Lesson, allowed: Iterable[str], to: str) -> bool:
    result = db.execute(
        update(Lesson)
        .where(Lesson.id == lesson.id, Lesson.status.in_(tuple(allowed)))
        .values(status=to)
        .execution_options(synchronize_session=False)
    )
    db.refresh(lesson, ["status"])
    return result.rowcount == 1


def cancel(
    db: Session, lesson: Lesson, *, allowed: Iterable[str], refund: bool = True
) -> bool:
    """Undo a one-to-one booking: the slot reopens and, with `refund`, the
    credit goes back and the teacher's held earning is reversed.

    Without `refund` (a late cancellation by the learner) the credit stays
    spent and the earning stays held: the teacher kept the time free, so
    `settle_ledger` pays it in full like a lesson that took place.

    Group lessons are refused: their `student_id` is a placeholder, and
    refunding it would hand the teacher a credit nobody paid.
    """
    if lesson.capacity > 1 or not transition(db, lesson, allowed, "cancelled"):
        return False
    free_slot(db, lesson.teacher, lesson.starts_at)
    if refund:
        credits.refund(db, lesson.student)
        db.execute(
            update(LedgerEntry)
            .where(LedgerEntry.lesson_id == lesson.id, LedgerEntry.state == "held")
            .values(state="reversed")
            .execution_options(synchronize_session="fetch")
        )
    return True


def record_join(db: Session, lesson: Lesson, user_id: str, now: datetime | None = None) -> None:
    """Note that someone entered the live room. First arrival only."""
    now = now or datetime.now(UTC)
    if not is_joinable(lesson, now):
        return
    if lesson.teacher and lesson.teacher.user_id == user_id:
        lesson.teacher_joined_at = lesson.teacher_joined_at or now
        return
    if lesson.capacity <= 1:
        if lesson.student_id == user_id:
            lesson.learner_joined_at = lesson.learner_joined_at or now
        return
    seat = (
        db.query(LessonParticipant)
        .filter(
            LessonParticipant.lesson_id == lesson.id,
            LessonParticipant.user_id == user_id,
            LessonParticipant.state.in_(("booked", "attended")),
        )
        .one_or_none()
    )
    if seat is not None:
        seat.state = "attended"
        lesson.learner_joined_at = lesson.learner_joined_at or now


def took_place(lesson: Lesson) -> bool:
    return lesson.teacher_joined_at is not None and lesson.learner_joined_at is not None


def complete_if_due(db: Session, lesson: Lesson, now: datetime | None = None) -> bool:
    """Mark a lesson completed once its time is up and both sides attended.

    `settle_ledger` releases the earning after the payout hold. A one-to-one
    earning exists since the booking; a group's is written here, one per
    learner who came. A lesson only one side joined stays "confirmed" for an
    admin to settle.
    """
    now = now or datetime.now(UTC)
    if now < ends_at(lesson) or not took_place(lesson):
        return False
    if not transition(db, lesson, ("confirmed",), "completed"):
        return False
    if lesson.capacity > 1:
        came = (
            db.query(LessonParticipant)
            .filter(
                LessonParticipant.lesson_id == lesson.id, LessonParticipant.state == "attended"
            )
            .count()
        )
        gross = pricing.group_seat_gross(lesson.teacher.rate_xaf)
        db.add_all(pricing.earning(lesson, gross) for _ in range(came))
    return True
