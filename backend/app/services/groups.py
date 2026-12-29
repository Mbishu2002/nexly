"""Group sessions: who is in them, and calling one off."""

from __future__ import annotations

from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from app.core.i18n import Locale, pick
from app.models import Lesson, LessonParticipant, User
from app.schemas import GroupSessionOut
from app.services import credits, events
from app.services.lessons import FREE_CHANGE_WINDOW, transition

HELD = ("booked", "attended")


def roster(db: Session, lesson_id: str) -> list[User]:
    return (
        db.query(User)
        .join(LessonParticipant, LessonParticipant.user_id == User.id)
        .filter(LessonParticipant.lesson_id == lesson_id, LessonParticipant.state.in_(HELD))
        .order_by(LessonParticipant.created_at)
        .all()
    )


def summary(db: Session, lesson: Lesson, user: User, locale: Locale) -> GroupSessionOut:
    people = roster(db, lesson.id)
    local = lesson.starts_at.astimezone(ZoneInfo(user.timezone))
    return GroupSessionOut(
        id=lesson.id,
        topic=pick(lesson, "topic", locale),
        teacher=lesson.teacher.name,
        teacherId=lesson.teacher_id,
        avatar=lesson.teacher.photo,
        date=local.date().isoformat(),
        time=local.strftime("%H:%M"),
        tz=user.timezone,
        duration=lesson.duration_minutes,
        capacity=lesson.capacity,
        booked=len(people),
        seatsLeft=max(0, lesson.capacity - len(people)),
        joined=any(p.id == user.id for p in people),
        refundable=lesson.starts_at - datetime.now(UTC) >= FREE_CHANGE_WINDOW,
        language=pick(lesson, "language", locale),
        level=pick(lesson, "level", locale),
    )


def cancel(db: Session, lesson: Lesson) -> bool:
    """The teacher calls it off: every learner gets their credit back. Does
    not commit. False if it was no longer open."""
    if not transition(db, lesson, ("confirmed",), "cancelled"):
        return False
    for person in roster(db, lesson.id):
        credits.refund(db, person)
        events.emit(db, person.id, "group_cancelled", **events.about(lesson))
    db.query(LessonParticipant).filter(
        LessonParticipant.lesson_id == lesson.id, LessonParticipant.state.in_(HELD)
    ).update({"state": "cancelled"}, synchronize_session=False)
    return True
