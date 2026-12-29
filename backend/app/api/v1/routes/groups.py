"""Group sessions.

A group lesson is a `Lesson` with `capacity > 1`; its roster lives in
`LessonParticipant` rather than the single `student_id` a one-to-one lesson
uses. The architecture plan caps MVP group size (`MAX_GROUP_SIZE`, default 6);
anything larger is Phase 2 and is refused here rather than silently allowed.
"""

from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func

from app.api.deps import CurrentUser, DbSession, ReqLocale
from app.core.config import settings
from app.core.i18n import pick
from app.models import Lesson, LessonParticipant
from app.schemas import GroupSessionDetail, GroupSessionOut, JoinGroupOut
from app.services import credits, events, groups
from app.services.lessons import FREE_CHANGE_WINDOW, are_blocked, is_joinable, is_over

router = APIRouter(prefix="/group-sessions", tags=["group sessions"])


def _seats_taken(db: DbSession, lesson_id: str) -> int:
    return (
        db.query(func.count(LessonParticipant.id))
        .filter(
            LessonParticipant.lesson_id == lesson_id,
            LessonParticipant.state.in_(("booked", "attended")),
        )
        .scalar()
        or 0
    )


@router.get("", response_model=list[GroupSessionOut])
def list_group_sessions(
    db: DbSession, user: CurrentUser, locale: ReqLocale
) -> list[GroupSessionOut]:
    now = datetime.now(UTC)
    rows = (
        db.query(Lesson)
        .filter(
            Lesson.capacity > 1,
            Lesson.starts_at >= now,
            Lesson.status.in_(("confirmed", "pending")),
        )
        .order_by(Lesson.starts_at)
        .all()
    )

    return [groups.summary(db, lesson, user, locale) for lesson in rows]


@router.get("/{lesson_id}", response_model=GroupSessionDetail)
def get_group_session(
    lesson_id: str, db: DbSession, user: CurrentUser, locale: ReqLocale
) -> GroupSessionDetail:
    lesson = db.get(Lesson, lesson_id)
    if lesson is None or lesson.capacity <= 1:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Group session not found")
    base = groups.summary(db, lesson, user, locale)
    mine = lesson.teacher.user_id == user.id
    return GroupSessionDetail(
        **base.model_dump(),
        description=pick(lesson, "description", locale),
        teacherHeadline=pick(lesson.teacher, "headline", locale),
        people=[p.name.split(" ")[0] for p in groups.roster(db, lesson.id)],
        mine=mine,
        joinable=(mine or base.joined) and is_joinable(lesson),
        status="over" if is_over(lesson) else lesson.status,
    )


@router.post("/{lesson_id}/join", response_model=JoinGroupOut, status_code=201)
def join_group_session(
    lesson_id: str, db: DbSession, user: CurrentUser
) -> JoinGroupOut:
    lesson = db.get(Lesson, lesson_id)
    if lesson is None or lesson.capacity <= 1:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Group session not found")
    if lesson.capacity > settings.max_group_size:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Group size above the current cap of {settings.max_group_size}",
        )
    if lesson.starts_at <= datetime.now(UTC):
        raise HTTPException(status.HTTP_409_CONFLICT, "That session has already started")

    if lesson.status != "confirmed":
        raise HTTPException(status.HTTP_409_CONFLICT, "This session is not open")
    if lesson.teacher.user_id == user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You cannot join your own session")
    if are_blocked(db, user.id, lesson.teacher.user_id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You cannot join this session")

    # Lock the session before reading its roster, or two learners racing for
    # the last seat both read "one left" and both get in.
    db.query(Lesson.id).filter(Lesson.id == lesson.id).with_for_update().one()

    existing = (
        db.query(LessonParticipant)
        .filter(
            LessonParticipant.lesson_id == lesson.id,
            LessonParticipant.user_id == user.id,
        )
        .one_or_none()
    )
    if existing and existing.state in {"booked", "attended"}:
        raise HTTPException(status.HTTP_409_CONFLICT, "You are already on this session")

    if _seats_taken(db, lesson.id) >= lesson.capacity:
        raise HTTPException(status.HTTP_409_CONFLICT, "This session is full")

    if not credits.spend(db, user):
        raise HTTPException(status.HTTP_402_PAYMENT_REQUIRED, "No Pass credits remaining")

    if existing:
        existing.state = "booked"
    else:
        db.add(LessonParticipant(lesson_id=lesson.id, user_id=user.id, state="booked"))
    events.emit(
        db, lesson.teacher.user_id, "group_joined", person=user.name, **events.about(lesson)
    )

    db.commit()

    return JoinGroupOut(
        id=lesson.id, seatsLeft=max(0, lesson.capacity - _seats_taken(db, lesson.id))
    )


@router.post("/{lesson_id}/leave", response_model=JoinGroupOut)
def leave_group_session(
    lesson_id: str, db: DbSession, user: CurrentUser
) -> JoinGroupOut:
    lesson = db.get(Lesson, lesson_id)
    if lesson is None or lesson.capacity <= 1:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Group session not found")

    # Two taps on Leave must not refund twice.
    db.query(Lesson.id).filter(Lesson.id == lesson.id).with_for_update().one()
    row = (
        db.query(LessonParticipant)
        .filter(
            LessonParticipant.lesson_id == lesson.id,
            LessonParticipant.user_id == user.id,
            LessonParticipant.state == "booked",
        )
        .one_or_none()
    )
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "You are not on this session")

    row.state = "cancelled"
    # The same rule as one-to-one lessons: free up to four hours before.
    refunded = lesson.starts_at - datetime.now(UTC) >= FREE_CHANGE_WINDOW
    if refunded:
        credits.refund(db, user)
    db.commit()

    return JoinGroupOut(
        id=lesson.id,
        seatsLeft=max(0, lesson.capacity - _seats_taken(db, lesson.id)),
        refunded=refunded,
    )
