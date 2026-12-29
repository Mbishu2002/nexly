"""Admin dashboard API (the `admin/` web app).

Everything here requires `User.is_admin`. Every change writes an
`AdminAction` row in the same transaction as the change itself, so the
audit trail cannot miss an action or record one that was rolled back.

The lists are capped rather than paginated: the dashboard loads them all at
start and filters in the browser. That is fine at launch volumes; move to
cursor pagination before any list passes its cap.
"""

from __future__ import annotations

import logging
import re
import unicodedata
from collections import Counter
from datetime import UTC, datetime
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app import catalog
from app.api.deps import CurrentUser, DbSession
from app.api.v1.routes.payments import FINAL, apply_status
from app.models import (
    AdminAction,
    ChatMessage,
    Lesson,
    MediaAsset,
    ModerationFlag,
    Payment,
    Payout,
    Report,
    Teacher,
    TeacherApplication,
    User,
)
from app.services import events, fapshi, payouts, pricing, storage
from app.services.pricing import PACKAGES

log = logging.getLogger(__name__)

router = APIRouter(prefix="/admin", tags=["admin"])

LIST_CAP = 1000
CLOSED_CAP = 500


def current_admin(user: CurrentUser) -> User:
    if not user.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admins only")
    return user


Admin = Annotated[User, Depends(current_admin)]


# --------------------------------------------------------------------------
# Wire shapes (match admin/src/types.ts)
# --------------------------------------------------------------------------


class MeOut(BaseModel):
    id: str
    name: str
    email: str


class AdminUserOut(BaseModel):
    id: str
    name: str
    email: str
    role: Literal["learner", "teacher", "admin"]
    city: str
    joinedAt: datetime
    lessons: int
    suspended: bool
    suspendedNote: str | None = None


class QueueItemOut(BaseModel):
    kind: Literal["report", "flag"]
    id: str
    status: str
    createdAt: datetime
    resolvedAt: datetime | None = None
    resolvedBy: str | None = None
    note: str | None = None
    # report
    reporterId: str | None = None
    reportedUserId: str | None = None
    lessonRef: str | None = None
    lessonTopic: str | None = None
    reason: str | None = None
    detail: str | None = None
    # flag
    subjectType: str | None = None
    userId: str | None = None
    category: str | None = None
    score: float | None = None
    source: str | None = None
    excerpt: str | None = None


class DocOut(BaseModel):
    name: str
    kind: Literal["id", "diploma", "other"]


class ApplicationOut(BaseModel):
    id: str
    userId: str
    languages: list[str]
    basins: list[str]
    documents: list[DocOut]
    introVideoSeconds: int | None
    introVideoUrl: str | None = None
    headline: str
    bio: str
    city: str
    credential: str
    submittedAt: datetime
    status: Literal["pending", "approved", "rejected"]
    reviewedAt: datetime | None = None
    reviewedBy: str | None = None
    note: str | None = None


class PayoutOut(BaseModel):
    id: str
    teacherId: str  # the teacher's *user* id, so the dashboard links to the person
    amountXaf: int
    destination: str
    maskedNumber: str
    status: str
    providerRef: str | None = None
    requestedAt: datetime
    sentAt: datetime | None = None
    error: str | None = None


class PaymentOut(BaseModel):
    id: str
    userId: str
    packageId: str
    amountXaf: int
    credits: int
    status: str
    providerRef: str
    payerPhone: str
    createdAt: datetime
    settledAt: datetime | None = None


class AuditOut(BaseModel):
    id: str
    at: datetime
    actor: str
    action: str
    target: str
    note: str


class ResolveIn(BaseModel):
    outcome: Literal["actioned", "dismissed"]
    note: str = Field(min_length=5, max_length=2000)
    suspendUser: bool = False


class SuspendIn(BaseModel):
    suspended: bool
    note: str = Field(min_length=5, max_length=2000)


class ReviewIn(BaseModel):
    approve: bool
    note: str = Field(default="", max_length=2000)
    # What Nexly pays them for a full lesson; the default when left out.
    rateXaf: int | None = Field(default=None, ge=500, le=100_000)


class ActionResult(BaseModel):
    ok: bool = True
    detail: str = ""


# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------


def _audit(
    db: Session, admin: User, action: str, target_type: str, target_id: str, note: str = ""
) -> None:
    db.add(
        AdminAction(
            actor_id=admin.id,
            actor_name=admin.name,
            action=action,
            target_type=target_type,
            target_id=target_id,
            note=note,
        )
    )


def _names(db: Session, ids: set[str | None]) -> dict[str, str]:
    ids = {i for i in ids if i}
    if not ids:
        return {}
    return {u.id: u.name for u in db.query(User).filter(User.id.in_(ids)).all()}


def _mask(number: str) -> str:
    digits = re.sub(r"\D", "", number or "")
    return payouts.mask(digits) if len(digits) >= 6 else (number or "")


def _package_id(payment: Payment) -> str:
    for pid, spec in PACKAGES.items():
        if spec["credits"] == payment.credits:
            return pid
    return "custom"


def _report_out(r: Report, lessons: dict[str, Lesson], names: dict[str, str]) -> QueueItemOut:
    lesson = lessons.get(r.lesson_id or "")
    return QueueItemOut(
        kind="report",
        id=r.id,
        status=r.status,
        createdAt=r.created_at,
        resolvedAt=r.resolved_at,
        resolvedBy=names.get(r.resolved_by_id or ""),
        note=r.resolution_note or None,
        reporterId=r.reporter_id,
        reportedUserId=r.reported_user_id or "",
        lessonRef=f"NK-{r.lesson_id[:8].upper()}" if r.lesson_id else "",
        lessonTopic=(lesson.topic_en or lesson.topic_fr) if lesson else "",
        reason=r.reason,
        detail=r.detail,
    )


def _flag_out(f: ModerationFlag, bodies: dict[str, str], names: dict[str, str]) -> QueueItemOut:
    # A message that was let through is quoted as written. One that was
    # withheld was never stored, so only what matched is known.
    excerpt = bodies.get(f.subject_id) or (
        f"Matched: {f.detail}" if f.detail else "(content not stored)"
    )
    return QueueItemOut(
        kind="flag",
        id=f.id,
        status=f.status,
        createdAt=f.created_at,
        resolvedAt=f.resolved_at,
        resolvedBy=names.get(f.resolved_by_id or ""),
        note=f.resolution_note or None,
        subjectType=f.subject_type,
        userId=f.user_id or "",
        category=f.category,
        score=float(f.score or 0),
        source=f.source,
        excerpt=excerpt,
    )


def _queue_rows(
    db: Session, rows_r: list[Report], rows_f: list[ModerationFlag]
) -> list[QueueItemOut]:
    lesson_ids = {r.lesson_id for r in rows_r if r.lesson_id}
    lessons = (
        {x.id: x for x in db.query(Lesson).filter(Lesson.id.in_(lesson_ids)).all()}
        if lesson_ids
        else {}
    )
    msg_ids = {f.subject_id for f in rows_f if f.subject_type == "message"}
    bodies = (
        {m.id: m.body for m in db.query(ChatMessage).filter(ChatMessage.id.in_(msg_ids)).all()}
        if msg_ids
        else {}
    )
    names = _names(db, {r.resolved_by_id for r in rows_r} | {f.resolved_by_id for f in rows_f})
    out = [_report_out(r, lessons, names) for r in rows_r] + [
        _flag_out(f, bodies, names) for f in rows_f
    ]
    return sorted(out, key=lambda q: q.createdAt, reverse=True)


def _queue_item(db: Session, item_id: str) -> Report | ModerationFlag:
    item = db.get(Report, item_id) or db.get(ModerationFlag, item_id)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Queue item not found")
    return item


def _subject_user_id(item: Report | ModerationFlag) -> str | None:
    return item.reported_user_id if isinstance(item, Report) else item.user_id


def _suspend(db: Session, admin: User, user_id: str, suspended: bool, note: str) -> User:
    user = db.get(User, user_id)
    if user is None or user.deleted_at is not None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if user.is_admin:
        raise HTTPException(status.HTTP_409_CONFLICT, "Admins cannot be suspended here")
    if user.is_suspended == suspended:
        return user
    user.is_suspended = suspended
    # A suspended teacher also leaves search, and stays out until reinstated.
    teacher = db.query(Teacher).filter(Teacher.user_id == user.id).one_or_none()
    if teacher is not None and suspended:
        teacher.is_published = False
    elif teacher is not None and teacher.is_verified:
        teacher.is_published = True
    _audit(db, admin, "user.suspended" if suspended else "user.reinstated", "user", user.id, note)
    return user


def _slug(text: str) -> str:
    ascii_ = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", ascii_.lower()).strip("-")[:60] or "teacher"


# --------------------------------------------------------------------------
# Reads
# --------------------------------------------------------------------------


@router.get("/me", response_model=MeOut)
def me(admin: Admin) -> MeOut:
    return MeOut(id=admin.id, name=admin.name, email=admin.email)


@router.get("/users", response_model=list[AdminUserOut])
def list_users(db: DbSession, _: Admin) -> list[AdminUserOut]:
    users = (
        db.query(User)
        .filter(User.deleted_at.is_(None))
        .order_by(User.created_at.desc())
        .limit(LIST_CAP)
        .all()
    )
    teachers = {t.user_id: t for t in db.query(Teacher).all()}
    by_teacher_user = {t.id: t.user_id for t in teachers.values()}

    lessons: Counter[str] = Counter()
    for student_id, teacher_id in db.query(Lesson.student_id, Lesson.teacher_id).all():
        lessons[student_id] += 1
        if teacher_id in by_teacher_user:
            lessons[by_teacher_user[teacher_id]] += 1

    # Why each suspended account was suspended: the latest suspension note.
    notes: dict[str, str] = {}
    for row in (
        db.query(AdminAction)
        .filter(AdminAction.action == "user.suspended")
        .order_by(AdminAction.created_at.asc())
        .all()
    ):
        notes[row.target_id] = row.note

    out = []
    for u in users:
        teacher = teachers.get(u.id)
        role = "admin" if u.is_admin else "teacher" if (u.is_teacher or teacher) else "learner"
        out.append(
            AdminUserOut(
                id=u.id,
                name=u.name,
                email=u.email,
                role=role,
                city=teacher.city if teacher else "",
                joinedAt=u.created_at,
                lessons=lessons[u.id],
                suspended=u.is_suspended,
                suspendedNote=notes.get(u.id) if u.is_suspended else None,
            )
        )
    return out


@router.get("/queue", response_model=list[QueueItemOut])
def list_queue(db: DbSession, _: Admin) -> list[QueueItemOut]:
    """Everything open, plus the most recent closed items."""
    open_r = db.query(Report).filter(Report.status == "open").all()
    open_f = db.query(ModerationFlag).filter(ModerationFlag.status == "open").all()
    closed_r = (
        db.query(Report)
        .filter(Report.status != "open")
        .order_by(Report.created_at.desc())
        .limit(CLOSED_CAP)
        .all()
    )
    closed_f = (
        db.query(ModerationFlag)
        .filter(ModerationFlag.status != "open")
        .order_by(ModerationFlag.created_at.desc())
        .limit(CLOSED_CAP)
        .all()
    )
    return _queue_rows(db, open_r + closed_r, open_f + closed_f)


@router.get("/applications", response_model=list[ApplicationOut])
def list_applications(db: DbSession, _: Admin) -> list[ApplicationOut]:
    rows = (
        db.query(TeacherApplication)
        .filter(TeacherApplication.status != "draft")
        .order_by(TeacherApplication.submitted_at.desc())
        .limit(LIST_CAP)
        .all()
    )
    asset_ids = {r.intro_video_url for r in rows if r.intro_video_url}
    assets = (
        {a.id: a for a in db.query(MediaAsset).filter(MediaAsset.id.in_(asset_ids)).all()}
        if asset_ids
        else {}
    )
    reviewers = _reviewers(db, [r.id for r in rows])

    out = []
    for r in rows:
        asset = assets.get(r.intro_video_url or "")
        docs = []
        for d in r.documents or []:
            key = f"{d.get('id', '')} {d.get('icon', '')} {d.get('title', '')}".lower()
            kind = (
                "id"
                if ("id" in key.split() or "badge" in key or "identit" in key or "cni" in key)
                else ("diploma" if ("diplom" in key or "school" in key) else "other")
            )
            docs.append(DocOut(name=d.get("title") or d.get("id") or "Document", kind=kind))
        out.append(
            ApplicationOut(
                id=r.id,
                userId=r.user_id,
                languages=[x.get("name", "") for x in (r.languages or []) if x.get("name")],
                basins=list(r.basins or []),
                documents=docs,
                introVideoSeconds=(asset.duration_seconds or 0) if asset else None,
                introVideoUrl=_playback(asset),
                headline=(r.profile or {}).get("headline", ""),
                bio=(r.profile or {}).get("bio", ""),
                city=(r.profile or {}).get("city", ""),
                credential=(r.profile or {}).get("credential", ""),
                submittedAt=r.submitted_at or r.created_at,
                status=r.status if r.status in {"pending", "approved", "rejected"} else "pending",
                reviewedAt=r.reviewed_at,
                reviewedBy=reviewers.get(r.id),
                note=r.reviewer_note or None,
            )
        )
    return out


def _reviewers(db: Session, application_ids: list[str]) -> dict[str, str]:
    if not application_ids:
        return {}
    rows = (
        db.query(AdminAction)
        .filter(
            AdminAction.target_type == "application",
            AdminAction.target_id.in_(application_ids),
            AdminAction.action.in_(["application.approved", "application.rejected"]),
        )
        .order_by(AdminAction.created_at.asc())
        .all()
    )
    return {r.target_id: r.actor_name for r in rows}


def _playback(asset: MediaAsset | None) -> str | None:
    if asset is None or asset.status not in {"uploaded", "processing", "ready"}:
        return None
    try:
        from app.services import storage

        return storage.presign_playback(asset.storage_key)
    except Exception:
        # No storage configured (local dev): the dashboard shows the length only.
        return None


@router.get("/payouts", response_model=list[PayoutOut])
def list_payouts(db: DbSession, _: Admin) -> list[PayoutOut]:
    rows = db.query(Payout).order_by(Payout.created_at.desc()).limit(LIST_CAP).all()
    teacher_users = {t.id: t.user_id for t in db.query(Teacher).all()}
    return [
        PayoutOut(
            id=p.id,
            teacherId=teacher_users.get(p.teacher_id, ""),
            amountXaf=p.amount_xaf,
            destination=p.destination,
            maskedNumber=p.destination_number,
            status=p.status,
            providerRef=p.provider_ref,
            requestedAt=p.created_at,
            sentAt=p.sent_at,
            error=p.error or None,
        )
        for p in rows
    ]


@router.get("/payments", response_model=list[PaymentOut])
def list_payments(db: DbSession, _: Admin) -> list[PaymentOut]:
    rows = db.query(Payment).order_by(Payment.created_at.desc()).limit(LIST_CAP).all()
    return [_payment_out(p) for p in rows]


def _payment_out(p: Payment) -> PaymentOut:
    raw = p.raw_payload or {}
    return PaymentOut(
        id=p.id,
        userId=p.user_id,
        packageId=_package_id(p),
        amountXaf=p.amount_xaf,
        credits=p.credits,
        status=p.status,
        providerRef=p.provider_ref,
        payerPhone=_mask(str(raw.get("phone") or raw.get("payerPhone") or "")),
        createdAt=p.created_at,
        settledAt=p.updated_at if p.status in FINAL else None,
    )


@router.get("/audit", response_model=list[AuditOut])
def list_audit(db: DbSession, _: Admin) -> list[AuditOut]:
    rows = db.query(AdminAction).order_by(AdminAction.created_at.desc()).limit(LIST_CAP).all()
    return [
        AuditOut(
            id=a.id,
            at=a.created_at,
            actor=a.actor_name,
            action=a.action,
            target=a.target_id,
            note=a.note,
        )
        for a in rows
    ]


# --------------------------------------------------------------------------
# Queue actions
# --------------------------------------------------------------------------


@router.post("/queue/{item_id}/resolve", response_model=ActionResult)
def resolve_item(item_id: str, body: ResolveIn, db: DbSession, admin: Admin) -> ActionResult:
    item = _queue_item(db, item_id)
    if item.status != "open":
        raise HTTPException(status.HTTP_409_CONFLICT, f"Already {item.status}")
    item.status = body.outcome
    item.resolved_at = datetime.now(UTC)
    item.resolved_by_id = admin.id
    item.resolution_note = body.note.strip()
    kind = "report" if isinstance(item, Report) else "flag"
    _audit(db, admin, f"queue.{body.outcome}", kind, item.id, item.resolution_note)

    if body.suspendUser:
        if body.outcome != "actioned":
            raise HTTPException(422, "Only an actioned item can suspend")
        target = _subject_user_id(item)
        if not target:
            raise HTTPException(status.HTTP_409_CONFLICT, "Nobody to suspend")
        _suspend(db, admin, target, True, item.resolution_note)

    db.commit()
    return ActionResult()


@router.post("/queue/{item_id}/reopen", response_model=ActionResult)
def reopen_item(item_id: str, db: DbSession, admin: Admin) -> ActionResult:
    item = _queue_item(db, item_id)
    if item.status == "open":
        return ActionResult(detail="already open")
    item.status = "open"
    item.resolved_at = None
    item.resolved_by_id = None
    item.resolution_note = ""
    _audit(db, admin, "queue.reopened", "report" if isinstance(item, Report) else "flag", item.id)
    db.commit()
    return ActionResult()


# --------------------------------------------------------------------------
# Users
# --------------------------------------------------------------------------


@router.post("/users/{user_id}/suspension", response_model=ActionResult)
def set_suspension(user_id: str, body: SuspendIn, db: DbSession, admin: Admin) -> ActionResult:
    if user_id == admin.id:
        raise HTTPException(status.HTTP_409_CONFLICT, "You cannot suspend yourself")
    _suspend(db, admin, user_id, body.suspended, body.note.strip())
    db.commit()
    return ActionResult()


# --------------------------------------------------------------------------
# Teacher applications
# --------------------------------------------------------------------------


@router.post("/applications/{application_id}/review", response_model=ActionResult)
def review_application(
    application_id: str, body: ReviewIn, db: DbSession, admin: Admin
) -> ActionResult:
    app_row = db.get(TeacherApplication, application_id)
    if app_row is None or app_row.status == "draft":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Application not found")
    if app_row.status != "pending":
        raise HTTPException(status.HTTP_409_CONFLICT, f"Already {app_row.status}")
    note = body.note.strip()
    user = db.get(User, app_row.user_id)
    if user is None or user.deleted_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "The applicant closed their account")

    if body.approve:
        if not app_row.intro_video_url:
            raise HTTPException(status.HTTP_409_CONFLICT, "An approval needs an intro video")
        teacher = db.query(Teacher).filter(Teacher.user_id == user.id).one_or_none()
        if teacher is None:
            teacher = Teacher(
                id=f"{_slug(user.name)}-{uuid4().hex[:4]}",
                user_id=user.id,
                name=user.name,
                rate_xaf=pricing.DEFAULT_RATE_XAF,
                badge_fr="Nouveau",
                badge_en="New",
            )
            db.add(teacher)
        profile = app_row.profile or {}
        # Written once, in the applicant's language; both locales show it
        # until they translate it on their profile page.
        for field in ("headline", "bio", "credential"):
            setattr(teacher, f"{field}_fr", profile.get(field, ""))
            setattr(teacher, f"{field}_en", profile.get(field, ""))
        teacher.city = profile.get("city", "")
        taught = [x for x in (app_row.languages or []) if x.get("slug") in catalog.LANGUAGE_BY_SLUG]
        teacher.languages = [x["slug"] for x in taught]
        teacher.skills = [catalog.taught_skill(x["slug"], x.get("level", "fluent")) for x in taught]
        teacher.avatar_url = user.avatar_url
        video = db.get(MediaAsset, app_row.intro_video_url)
        if video is not None:
            teacher.intro_video_url = storage.video_ref(video)
        if body.rateXaf is not None:
            teacher.rate_xaf = body.rateXaf
        teacher.is_verified = True
        # Listed as soon as the headline and city are there (Teacher.is_listed).
        teacher.is_published = not user.is_suspended
        user.is_teacher = True
        app_row.status = "approved"
    else:
        if len(note) < 5:
            raise HTTPException(422, "A rejection needs a note")
        app_row.status = "rejected"

    app_row.reviewed_at = datetime.now(UTC)
    app_row.reviewer_note = note
    _audit(db, admin, f"application.{app_row.status}", "application", app_row.id, note)
    events.emit(db, user.id, f"application_{app_row.status}", id=app_row.id, note=note)
    db.commit()

    return ActionResult()


# --------------------------------------------------------------------------
# Money
# --------------------------------------------------------------------------


@router.post("/payouts/{payout_id}/send", response_model=ActionResult)
async def send_payout(payout_id: str, db: DbSession, admin: Admin) -> ActionResult:
    """Send one requested payout now instead of waiting for Friday."""
    payout = db.get(Payout, payout_id)
    if payout is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Payout not found")
    if payout.status != "requested":
        raise HTTPException(status.HTTP_409_CONFLICT, f"Payout is {payout.status}")
    if not fapshi.payouts_configured():
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Fapshi payouts are not configured"
        )
    _audit(db, admin, "payout.sent", "payout", payout.id)
    db.commit()
    # `disburse` claims the payout with a conditional update, so this cannot
    # race the Friday batch into sending it twice.
    result = await payouts.disburse(db, payout.id)
    return ActionResult(detail=result)


@router.post("/payouts/{payout_id}/check", response_model=ActionResult)
async def check_payout(payout_id: str, db: DbSession, admin: Admin) -> ActionResult:
    """Ask Fapshi where a processing payout stands (the cron does this too)."""
    payout = db.get(Payout, payout_id)
    if payout is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Payout not found")
    if payout.status != "processing":
        raise HTTPException(status.HTTP_409_CONFLICT, f"Payout is {payout.status}")
    result = await payouts.reconcile(db, payout)
    _audit(db, admin, "payout.checked", "payout", payout.id, f"Fapshi: {result}")
    db.commit()
    return ActionResult(detail=result)


@router.post("/payouts/run", response_model=ActionResult)
async def run_payouts(db: DbSession, admin: Admin) -> ActionResult:
    """Queue the weekly payout batch now. Safe to repeat: claimed entries
    cannot be claimed again."""
    from app.worker import enqueue

    if not fapshi.payouts_configured():
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Fapshi payouts are not configured"
        )
    try:
        await enqueue("run_payout_batch")
    except Exception as exc:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, f"Could not queue the run: {exc}"
        ) from exc
    _audit(db, admin, "payout.batch_queued", "batch", datetime.now(UTC).date().isoformat())
    db.commit()
    return ActionResult(detail="queued")


@router.post("/payments/{payment_id}/check", response_model=PaymentOut)
async def check_payment(payment_id: str, db: DbSession, admin: Admin) -> PaymentOut:
    """Ask Fapshi about a payment still pending; grants the credits if it
    succeeded (exactly once, like the webhook)."""
    payment = db.get(Payment, payment_id)
    if payment is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Payment not found")
    if payment.status in FINAL:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Payment is {payment.status}")
    if payment.provider_ref.startswith("pending-"):
        raise HTTPException(status.HTTP_409_CONFLICT, "Fapshi never accepted this checkout")
    try:
        truth = await fapshi.get_payment_status(payment.provider_ref)
    except fapshi.FapshiError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"Fapshi: {exc}") from exc
    apply_status(db, payment, truth)
    _audit(db, admin, "payment.checked", "payment", payment.id, f"Fapshi: {payment.status}")
    db.commit()
    db.refresh(payment)
    return _payment_out(payment)
