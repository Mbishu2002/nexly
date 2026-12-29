from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError

from app.api.deps import CurrentUser, DbSession, ReqLocale
from app.api.v1.routes.ws import queue_message_push
from app.core.i18n import Locale
from app.core.ratelimit import MESSAGE_LIMIT, limit
from app.models import Block, ChatMessage, MediaAsset, Teacher, User
from app.models import Thread as ThreadRow
from app.schemas import Message, MessageAttachment, OpenThreadIn, SendMessageIn, Thread
from app.services import moderation
from app.services.lessons import are_blocked

router = APIRouter(prefix="/me/threads", tags=["messaging"])


def _clock(when: datetime, tz: str, locale: Locale) -> str:
    local = when.astimezone(ZoneInfo(tz))
    today = datetime.now(ZoneInfo(tz)).date()
    if local.date() == today:
        return local.strftime("%H:%M")
    if (today - local.date()).days == 1:
        return "Hier" if locale == "fr" else "Yesterday"
    return local.strftime("%d/%m")


def _is_participant(row: ThreadRow | None, user: User) -> bool:
    """The learner, or the user behind the thread's teacher. Both sides can
    read and reply; anyone else gets the same 404 as a missing thread."""
    if row is None:
        return False
    return row.student_id == user.id or bool(row.teacher and row.teacher.user_id == user.id)


def _other_id(row: ThreadRow, user: User) -> str | None:
    if row.student_id != user.id:
        return row.student_id
    return row.teacher.user_id if row.teacher else None


def _blocks(db: DbSession, user: User) -> tuple[set[str], set[str]]:
    """Who the user has blocked, and who has blocked them."""
    rows = db.query(Block).filter(or_(Block.blocker_id == user.id, Block.blocked_id == user.id))
    mine, theirs = set(), set()
    for b in rows:
        if b.blocker_id == user.id:
            mine.add(b.blocked_id)
        else:
            theirs.add(b.blocker_id)
    return mine, theirs


def _to_thread(db: DbSession, row: ThreadRow, user: User, locale: Locale, blocks=None) -> Thread:
    mine, theirs = blocks or _blocks(db, user)
    other = _other_id(row, user)
    tz = user.timezone
    # Name and avatar are the *other* participant's, so the teacher sees the
    # learner and the learner sees the teacher.
    viewer_is_teacher = row.student_id != user.id
    if viewer_is_teacher:
        name = row.student.name if row.student else ""
        avatar = row.student.photo if row.student else None
    else:
        name = row.teacher.name if row.teacher else ""
        avatar = row.teacher.photo if row.teacher else None
    messages = [
        Message(
            from_="me" if m.sender_id == user.id else "them",
            text=m.body,
            time=_clock(m.sent_at, tz, locale),
            day=m.sent_at.astimezone(ZoneInfo(tz)).date().isoformat(),
            clock=m.sent_at.astimezone(ZoneInfo(tz)).strftime("%H:%M"),
            attachment=(
                MessageAttachment(
                    assetId=m.attachment_asset_id,
                    name=m.attachment_name or "",
                    contentType=m.attachment.content_type if m.attachment else "",
                )
                if m.attachment_asset_id
                else None
            ),
        )
        for m in row.messages
    ]
    unread = sum(1 for m in row.messages if m.sender_id != user.id and m.read_at is None)
    last = row.messages[-1] if row.messages else None

    return Thread(
        id=row.id,
        teacherId=row.teacher_id,
        name=name,
        avatar=avatar,
        preview=(last.body or f"📎 {last.attachment_name or ''}") if last else "",
        time=_clock(last.sent_at, tz, locale) if last else "",
        unread=unread,
        messages=messages,
        studentId=row.student_id,
        asTeacher=viewer_is_teacher,
        personId=other or "",
        blocked=other in mine or other in theirs,
        blockedByMe=other in mine,
    )


@router.get("", response_model=list[Thread])
def list_threads(db: DbSession, user: CurrentUser, locale: ReqLocale) -> list[Thread]:
    rows = db.execute(
        select(ThreadRow)
        .outerjoin(Teacher, Teacher.id == ThreadRow.teacher_id)
        .where(or_(ThreadRow.student_id == user.id, Teacher.user_id == user.id))
    ).scalars().all()
    # Most recently active first, by the instant of the last message, not its label: "Yesterday" would
    # sort above "14:05".
    rows = sorted(
        rows, key=lambda r: r.messages[-1].sent_at if r.messages else r.created_at, reverse=True
    )
    blocks = _blocks(db, user)
    return [_to_thread(db, r, user, locale, blocks) for r in rows]


@router.post(
    "",
    response_model=Thread,
    dependencies=[Depends(limit("open-thread", 20, 3600, by="user"))],
)
def open_thread(
    body: OpenThreadIn, db: DbSession, user: CurrentUser, locale: ReqLocale
) -> Thread:
    """The conversation with a teacher, started if there is none yet, so a
    learner can ask a question before booking."""
    teacher = db.get(Teacher, body.teacherId)
    if teacher is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Teacher not found")
    if teacher.user_id == user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You cannot message yourself")

    mine = select(ThreadRow).where(
        ThreadRow.teacher_id == teacher.id, ThreadRow.student_id == user.id
    )
    row = db.execute(mine).scalar_one_or_none()
    if row is None:
        # An existing conversation stays readable; a new one needs a teacher
        # who is listed and no block between the two.
        if not teacher.is_listed:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Teacher not found")
        if are_blocked(db, user.id, teacher.user_id):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Messaging is blocked")
        row = ThreadRow(teacher_id=teacher.id, student_id=user.id)
        db.add(row)
        try:
            db.commit()
        except IntegrityError:  # two taps at once: the other one made it
            db.rollback()
            row = db.execute(mine).scalar_one()
    return _to_thread(db, row, user, locale)


@router.get("/{thread_id}", response_model=Thread)
def get_thread(thread_id: str, db: DbSession, user: CurrentUser, locale: ReqLocale) -> Thread:
    row = db.get(ThreadRow, thread_id)
    if not _is_participant(row, user):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Thread not found")

    # Opening a thread marks the other side's messages read.
    for m in row.messages:
        if m.sender_id != user.id and m.read_at is None:
            m.read_at = datetime.now(UTC)
    db.commit()

    return _to_thread(db, row, user, locale)


@router.post(
    "/{thread_id}/messages",
    response_model=Thread,
    status_code=status.HTTP_201_CREATED,
    # Shares its budget with messages sent over the WebSocket.
    dependencies=[Depends(limit(*MESSAGE_LIMIT, by="user"))],
)
def send_message(
    thread_id: str,
    body: SendMessageIn,
    db: DbSession,
    user: CurrentUser,
    locale: ReqLocale,
    background: BackgroundTasks,
) -> Thread:
    row = db.get(ThreadRow, thread_id)
    if not _is_participant(row, user):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Thread not found")

    # A block must stop delivery in both directions, not just hide the thread.
    other_user_id = _other_id(row, user)
    if other_user_id and are_blocked(db, user.id, other_user_id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Messaging is blocked")

    text = body.text.strip()
    asset = None
    if body.attachmentAssetId:
        asset = db.get(MediaAsset, body.attachmentAssetId)
        # Only your own, finished upload of the right kind can be attached.
        if asset is None or asset.owner_id != user.id or asset.kind != "message_attachment":
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Attachment not found")
        if asset.status not in {"uploaded", "processing", "ready"}:
            raise HTTPException(status.HTTP_409_CONFLICT, "Attachment upload is not finished")
    if not text and asset is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Message is empty")

    # The same check as the live socket, so switching transport avoids nothing.
    verdict = moderation.classify_text(text)
    if verdict.blocked:
        moderation.record_flag(
            db, subject_type="message", subject_id=row.id, user_id=user.id, verdict=verdict
        )
        db.commit()
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Message withheld for review")

    message = ChatMessage(
        thread_id=row.id,
        sender_id=user.id,
        body=text,
        attachment_asset_id=asset.id if asset else None,
        attachment_name=(body.attachmentName or "fichier")[:255] if asset else None,
    )
    db.add(message)
    db.flush()
    if verdict.flagged:
        moderation.record_flag(
            db, subject_type="message", subject_id=message.id, user_id=user.id, verdict=verdict
        )
    db.commit()
    if other_user_id:
        background.add_task(
            queue_message_push,
            other_user_id, user.name, text or f"📎 {message.attachment_name}", row.id,
        )
    db.refresh(row)
    return _to_thread(db, row, user, locale)
