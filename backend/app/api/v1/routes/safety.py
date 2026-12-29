"""Reporting and blocking, from a lesson or from a conversation."""

from fastapi import APIRouter, Depends, HTTPException, status

from app import catalog
from app.api.deps import CurrentUser, DbSession, ReqLocale
from app.catalog import t
from app.core.i18n import Locale
from app.core.ratelimit import limit
from app.models import Block, Report, Thread, User
from app.schemas import (
    BlockedPerson,
    ReportContext,
    ReportReason,
    ReportTarget,
    SubmitReportIn,
    SubmittedReport,
)

router = APIRouter(prefix="/me", tags=["safety"])

_ROLES = {"teacher": ("Enseignant", "Teacher"), "learner": ("Apprenant", "Learner")}


def report_context(
    locale: Locale, *, person: str, role: str, subject: str = "", when: str = "",
    can_block: bool = True, avatar: str | None = None,
) -> ReportContext:
    return ReportContext(
        promise=t(catalog.REPORT_PROMISE, locale),
        target=ReportTarget(
            person=person,
            avatar=avatar,
            role=t(_ROLES[role], locale) if role else "",
            subject=subject,
            when=when,
        ),
        reasons=[
            ReportReason(id=r["id"], label=t(r["label"], locale), detail=t(r["detail"], locale))
            for r in catalog.REPORT_REASONS
        ],
        minDetailChars=catalog.MIN_REPORT_DETAIL_CHARS,
        canBlock=can_block,
    )


def file_report(
    db: DbSession,
    user: User,
    body: SubmitReportIn,
    *,
    reported_user_id: str | None,
    lesson_id: str | None = None,
    thread_id: str | None = None,
) -> SubmittedReport:
    """Put it in the admin queue. A block asked for with it applies at once,
    not after triage: waiting a day to stop contact is the wrong default."""
    if body.reason not in {r["id"] for r in catalog.REPORT_REASONS}:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Unknown reason")
    if len(body.details.strip()) < catalog.MIN_REPORT_DETAIL_CHARS:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"Please describe what happened in at least "
            f"{catalog.MIN_REPORT_DETAIL_CHARS} characters",
        )
    report = Report(
        reporter_id=user.id,
        reported_user_id=reported_user_id,
        lesson_id=lesson_id,
        thread_id=thread_id,
        reason=body.reason,
        detail=body.details.strip(),
    )
    db.add(report)
    if body.block and reported_user_id:
        block(db, user.id, reported_user_id)
    db.commit()
    return SubmittedReport(ref=f"NK-{report.id[:8].upper()}")


def block(db: DbSession, blocker_id: str, blocked_id: str) -> None:
    """Idempotent. Does not commit."""
    exists = (
        db.query(Block.id)
        .filter(Block.blocker_id == blocker_id, Block.blocked_id == blocked_id)
        .first()
    )
    if not exists:
        db.add(Block(blocker_id=blocker_id, blocked_id=blocked_id))


# --------------------------------------------------------------------------
# From a conversation
# --------------------------------------------------------------------------


def _other_side(db: DbSession, thread_id: str, user: User) -> tuple[User, str]:
    """The other person in a conversation of the caller's, and their role."""
    row = db.get(Thread, thread_id)
    teacher_user = row.teacher.user if row and row.teacher else None
    if row is not None and row.student_id == user.id and teacher_user is not None:
        return teacher_user, "teacher"
    if row is not None and teacher_user is not None and teacher_user.id == user.id:
        return row.student, "learner"
    raise HTTPException(status.HTTP_404_NOT_FOUND, "Thread not found")


@router.get("/threads/{thread_id}/report-context", response_model=ReportContext)
def get_thread_report_context(
    thread_id: str, db: DbSession, user: CurrentUser, locale: ReqLocale
) -> ReportContext:
    other, role = _other_side(db, thread_id, user)
    photo = other.photo or (other.teacher.photo if other.teacher else None)
    return report_context(locale, person=other.name, role=role, avatar=photo)


@router.post(
    "/threads/{thread_id}/reports",
    response_model=SubmittedReport,
    status_code=201,
    dependencies=[Depends(limit("report", 10, 3600, by="user"))],
)
def report_thread(
    thread_id: str, body: SubmitReportIn, db: DbSession, user: CurrentUser
) -> SubmittedReport:
    other, _ = _other_side(db, thread_id, user)
    return file_report(db, user, body, reported_user_id=other.id, thread_id=thread_id)


@router.post("/threads/{thread_id}/block", status_code=status.HTTP_204_NO_CONTENT)
def block_from_thread(thread_id: str, db: DbSession, user: CurrentUser) -> None:
    other, _ = _other_side(db, thread_id, user)
    block(db, user.id, other.id)
    db.commit()


# --------------------------------------------------------------------------
# The list
# --------------------------------------------------------------------------


@router.get("/blocks", response_model=list[BlockedPerson])
def list_blocked(db: DbSession, user: CurrentUser) -> list[BlockedPerson]:
    rows = (
        db.query(Block, User)
        .join(User, User.id == Block.blocked_id)
        .filter(Block.blocker_id == user.id)
        .order_by(Block.created_at.desc())
        .all()
    )
    return [
        BlockedPerson(
            id=person.id,
            name=person.name,
            avatar=person.teacher.photo if person.teacher else person.photo,
            since=row.created_at.date().isoformat(),
        )
        for row, person in rows
    ]


@router.delete("/blocks/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def unblock(user_id: str, db: DbSession, user: CurrentUser) -> None:
    db.query(Block).filter(Block.blocker_id == user.id, Block.blocked_id == user_id).delete()
    db.commit()
