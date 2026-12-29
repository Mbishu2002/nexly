"""The live session: LiveKit join, in-session state, wrap-up and moderation."""

import json
from datetime import UTC, datetime
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status

from app import catalog
from app.api.deps import CurrentUser, DbSession, ReqLocale
from app.api.v1.routes.safety import file_report, report_context
from app.catalog import t
from app.core.config import settings
from app.core.i18n import Locale, pick
from app.core.ratelimit import limit
from app.models import (
    Lesson,
    LessonBoard,
    LessonNote,
    LessonParticipant,
    Review,
    SessionReview,
    User,
)
from app.schemas import (
    ClassroomJoin,
    ClassroomNoteIn,
    ClassroomSession,
    ClassroomToken,
    CreatedReview,
    Highlight,
    PhoneticGuide,
    ReportContext,
    SessionNote,
    SessionSummary,
    SubmitReportIn,
    SubmitReviewIn,
    SubmittedReport,
    VocabItem,
)
from app.services import events
from app.services import lessons as lesson_service
from app.services.livekit import (
    LiveKitNotConfigured,
    create_join_token,
    room_name_for_lesson,
    verify_webhook,
)

router = APIRouter(prefix="/sessions", tags=["classroom"])

_HIGHLIGHTS: list[tuple[str, tuple[str, str]]] = [
    ("clarity", ("Explications claires", "Clear explanations")),
    ("patience", ("Patient·e et encourageant·e", "Patient and encouraging")),
    ("culture", ("Contexte culturel riche", "Rich cultural context")),
    ("pronunciation", ("Correction de la prononciation", "Pronunciation coaching")),
    ("materials", ("Bons supports", "Good materials")),
]


def _participant(db: DbSession, lesson: Lesson, user_id: str) -> str:
    """'teacher' or 'student' -- or raise, if the caller is neither.

    The teacher check comes first: on a group lesson `student_id` holds the
    teacher's own user as a placeholder owner, and the real learners are the
    booked `LessonParticipant` rows.
    """
    if lesson.teacher and lesson.teacher.user_id == user_id:
        return "teacher"
    if lesson.capacity <= 1 and lesson.student_id == user_id:
        return "student"
    if lesson.capacity > 1:
        booked = (
            db.query(LessonParticipant.id)
            .filter(
                LessonParticipant.lesson_id == lesson.id,
                LessonParticipant.user_id == user_id,
                LessonParticipant.state.in_(("booked", "attended")),
            )
            .first()
        )
        if booked:
            return "student"
    raise HTTPException(status.HTTP_403_FORBIDDEN, "Not a participant in this session")


def _require_lesson(db: DbSession, lesson_id: str, user_id: str) -> tuple[Lesson, str]:
    lesson = db.get(Lesson, lesson_id)
    if lesson is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Session not found")
    return lesson, _participant(db, lesson, user_id)


def _local_day(lesson: Lesson, user: User) -> str:
    return lesson.starts_at.astimezone(ZoneInfo(user.timezone)).date().isoformat()


def _build_session(db: DbSession, lesson: Lesson, user, locale) -> ClassroomSession:
    board = (
        db.query(LessonBoard).filter(LessonBoard.lesson_id == lesson.id).one_or_none()
    )
    notes = (
        db.query(LessonNote)
        .filter(LessonNote.lesson_id == lesson.id)
        .order_by(LessonNote.created_at)
        .all()
    )
    elapsed = max(0, int((datetime.now(UTC) - lesson.starts_at).total_seconds()))

    guide = (board.phonetic_guide if board else {}) or {}
    return ClassroomSession(
        id=lesson.id,
        role=_participant(db, lesson, user.id),
        teacher=lesson.teacher.name if lesson.teacher else "",
        # A group lesson has no single learner to name.
        student=lesson.student.name if lesson.capacity <= 1 else pick(lesson, "topic", locale),
        startsInSeconds=max(0, int((lesson.starts_at - datetime.now(UTC)).total_seconds())),
        elapsedSeconds=min(elapsed, lesson.duration_minutes * 60),
        lengthSeconds=lesson.duration_minutes * 60,
        latency="",
        boardTitle=pick(board, "title", locale) if board else pick(lesson, "topic", locale),
        vocab=[
            VocabItem(word=v.get("word", ""), gloss=v.get(f"gloss_{locale}", ""))
            for v in ((board.vocab if board else []) or [])
        ],
        phoneticGuide=PhoneticGuide(
            target=guide.get("target", ""),
            ipa=guide.get("ipa", ""),
            hint=guide.get(f"hint_{locale}", ""),
        ),
        notes=[
            SessionNote(
                from_="me" if n.author_id == user.id else "teacher",
                author=(
                    user.name
                    if n.author_id == user.id
                    else (n.author.name if n.author else "")
                ),
                text=n.body,
            )
            for n in notes
        ],
    )


@router.get("/{lesson_id}/classroom", response_model=ClassroomSession)
def get_classroom(
    lesson_id: str, db: DbSession, user: CurrentUser, locale: ReqLocale
) -> ClassroomSession:
    lesson, _ = _require_lesson(db, lesson_id, user.id)
    return _build_session(db, lesson, user, locale)


@router.post("/{lesson_id}/notes", response_model=ClassroomSession, status_code=201)
def add_classroom_note(
    lesson_id: str,
    body: ClassroomNoteIn,
    db: DbSession,
    user: CurrentUser,
    locale: ReqLocale,
) -> ClassroomSession:
    """Append to the shared lesson notes. Any participant may write."""
    lesson, _ = _require_lesson(db, lesson_id, user.id)
    db.add(LessonNote(lesson_id=lesson.id, author_id=user.id, body=body.text.strip()))
    db.commit()
    return _build_session(db, lesson, user, locale)


@router.post("/{lesson_id}/token", response_model=ClassroomToken)
def issue_token(lesson_id: str, db: DbSession, user: CurrentUser) -> ClassroomToken:
    """Mint a LiveKit join token for a session the caller is part of."""
    lesson, role = _require_lesson(db, lesson_id, user.id)

    if lesson.status == "cancelled":
        raise HTTPException(status.HTTP_409_CONFLICT, "Session was cancelled")
    if lesson.status == "pending":
        raise HTTPException(status.HTTP_409_CONFLICT, "The teacher has not confirmed this session yet")
    if lesson_service.is_over(lesson):
        raise HTTPException(status.HTTP_410_GONE, "This session has ended")
    if lesson.starts_at - datetime.now(UTC) > lesson_service.JOIN_WINDOW:
        raise HTTPException(status.HTTP_425_TOO_EARLY, "The classroom is not open yet")

    room = lesson.room_name or room_name_for_lesson(lesson.id)
    if not lesson.room_name:
        lesson.room_name = room
        db.commit()

    try:
        token = create_join_token(
            room=room, identity=user.id, display_name=user.name, can_publish=True
        )
    except LiveKitNotConfigured as exc:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "The live classroom is not available right now"
        ) from exc

    return ClassroomToken(url=settings.livekit_url, token=token, room=room, identity=user.id)


@router.post("/{lesson_id}/join", response_model=ClassroomJoin)
def join_classroom(
    lesson_id: str, db: DbSession, user: CurrentUser, locale: ReqLocale
) -> ClassroomJoin:
    """Token plus opening state in one call.

    The client needs both to render the classroom, and two round-trips on a
    Cameroonian mobile connection is a visible delay.
    """
    creds = issue_token(lesson_id, db, user)
    lesson, _ = _require_lesson(db, lesson_id, user.id)
    return ClassroomJoin(
        url=creds.url,
        token=creds.token,
        room=creds.room,
        identity=creds.identity,
        session=_build_session(db, lesson, user, locale),
    )


@router.post("/livekit/webhook", include_in_schema=False)
async def livekit_webhook(
    request: Request,
    db: DbSession,
    authorization: Annotated[str | None, Header()] = None,
) -> dict[str, str]:
    """Room lifecycle events.

    `participant_joined` records who turned up. `room_finished` completes the
    lesson if its time is up and both sides came; a room that empties early
    is left to the worker, which completes it at the scheduled end. Neither
    pays anyone: `settle_ledger` releases earnings after the payout hold.
    """
    raw = await request.body()
    try:
        genuine = verify_webhook(raw, authorization)
    except LiveKitNotConfigured as exc:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Live classroom is not configured"
        ) from exc
    if not genuine:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Bad webhook signature")

    try:
        body = json.loads(raw)
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid JSON") from exc
    event = body.get("event")
    # LiveKit sends `room` as an object; accept a bare name too so a proxy that
    # flattens the payload does not silently drop every completion event.
    raw_room = body.get("room") or {}
    room = raw_room if isinstance(raw_room, str) else raw_room.get("name", "")

    if event not in ("participant_joined", "room_finished") or not room.startswith("lesson-"):
        return {"status": "ignored"}

    lesson = db.get(Lesson, room.removeprefix("lesson-"))
    if lesson is None:
        return {"status": "ignored"}

    if event == "participant_joined":
        identity = (body.get("participant") or {}).get("identity", "")
        lesson_service.record_join(db, lesson, identity)
    else:
        lesson_service.complete_if_due(db, lesson)
    db.commit()

    return {"status": "ok"}


@router.get("/{lesson_id}/summary", response_model=SessionSummary)
def get_summary(
    lesson_id: str, db: DbSession, user: CurrentUser, locale: ReqLocale
) -> SessionSummary:
    lesson, _ = _require_lesson(db, lesson_id, user.id)
    return SessionSummary(
        id=lesson.id,
        teacher=lesson.teacher.name if lesson.teacher else "",
        teacherId=lesson.teacher_id,
        avatar=lesson.teacher.photo if lesson.teacher else None,
        credential=pick(lesson.teacher, "credential", locale) if lesson.teacher else "",
        duration=lesson.duration_minutes,
        subject=pick(lesson, "topic", locale),
        when=_local_day(lesson, user),
        highlights=[
            Highlight(id=hid, label=t(label, locale)) for hid, label in _HIGHLIGHTS
        ],
        remainingSessions=user.pass_credits,
    )


@router.post(
    "/{lesson_id}/review",
    response_model=CreatedReview,
    status_code=201,
    dependencies=[Depends(limit("review", 20, 3600, by="user"))],
)
def submit_review(
    lesson_id: str, body: SubmitReviewIn, db: DbSession, user: CurrentUser
) -> CreatedReview:
    lesson, role = _require_lesson(db, lesson_id, user.id)
    if role != "student":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the learner can review a session")

    # Both sides having joined is enough: people leave a minute early.
    if lesson.status != "completed" and not lesson_service.took_place(lesson):
        raise HTTPException(status.HTTP_409_CONFLICT, "You can review a session once it has taken place")

    existing = (
        db.query(SessionReview)
        .filter(SessionReview.lesson_id == lesson.id, SessionReview.author_id == user.id)
        .one_or_none()
    )
    if existing:
        raise HTTPException(status.HTTP_409_CONFLICT, "This session has already been reviewed")

    review = SessionReview(
        lesson_id=lesson.id,
        author_id=user.id,
        rating=body.rating,
        highlights=body.highlights,
        comment=body.comment,
        show_profile=body.showProfile,
    )
    db.add(review)

    # A public Review is only created when the learner agreed to show it.
    if body.showProfile and lesson.teacher:
        db.add(
            Review(
                teacher_id=lesson.teacher_id,
                author_id=user.id,
                author_name=user.name,
                rating=body.rating,
                body=body.comment,
            )
        )
        teacher = lesson.teacher
        total = teacher.rating * teacher.reviews_count + body.rating
        teacher.reviews_count += 1
        teacher.rating = round(total / teacher.reviews_count, 2)
        events.emit(
            db, teacher.user_id, "review_new",
            id=teacher.id, person=user.name, count=body.rating,
        )

    db.commit()
    return CreatedReview(id=review.id)


def _reported(lesson: Lesson, role: str, locale: Locale) -> tuple[str, str, str | None]:
    """Who a report about this session is about: name, role and user id. A
    teacher reporting a group session reports the session, not one person."""
    if role == "student":
        return lesson.teacher.name, "teacher", lesson.teacher.user_id
    if lesson.capacity > 1:
        return pick(lesson, "topic", locale), "", None
    return lesson.student.name, "learner", lesson.student_id


def _reported_photo(lesson: Lesson, role: str) -> str | None:
    if role == "student":
        return lesson.teacher.photo
    if lesson.capacity > 1:
        return None
    return lesson.student.photo


@router.get("/{lesson_id}/report-context", response_model=ReportContext)
def get_report_context(
    lesson_id: str, db: DbSession, user: CurrentUser, locale: ReqLocale
) -> ReportContext:
    lesson, role = _require_lesson(db, lesson_id, user.id)
    person, person_role, person_id = _reported(lesson, role, locale)
    return report_context(
        locale,
        person=person,
        role=person_role,
        subject=pick(lesson, "topic", locale),
        when=_local_day(lesson, user),
        can_block=person_id is not None,
        avatar=_reported_photo(lesson, role),
    )


@router.post(
    "/{lesson_id}/reports",
    response_model=SubmittedReport,
    status_code=201,
    dependencies=[Depends(limit("report", 10, 3600, by="user"))],
)
def submit_report(
    lesson_id: str, body: SubmitReportIn, db: DbSession, user: CurrentUser
) -> SubmittedReport:
    lesson, role = _require_lesson(db, lesson_id, user.id)
    _, _, person_id = _reported(lesson, role, "en")
    return file_report(db, user, body, reported_user_id=person_id, lesson_id=lesson.id)
