"""Arq background worker.

    arq app.worker.WorkerSettings

Jobs fall into two kinds:

- **queued** — enqueued from a request (`enqueue("send_message_push", ...)`),
  for work that must not sit in the request path.
- **cron** — scheduled here: reminders, settling the payout ledger, reaping
  abandoned uploads.

Every job opens and closes its own session. Jobs run outside the request
lifecycle, so there is no dependency-injected session to borrow, and a
long-lived one would hold a connection open between runs.

All cron jobs are idempotent: Arq can run one twice after a restart, and
"twice" must not mean two reminders or two payouts.
"""

from __future__ import annotations

import asyncio
import logging
import tempfile
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from arq import cron, func
from arq.connections import RedisSettings
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import SessionLocal
from app.models import (
    LedgerEntry,
    Lesson,
    LessonParticipant,
    MediaAsset,
    Notification,
    Payout,
    PayoutAccount,
    Teacher,
    User,
)
from app.services import events, fapshi, notify, payouts, storage, transcode
from app.services import lessons as lesson_service

log = logging.getLogger(__name__)


def _redis_settings() -> RedisSettings:
    return RedisSettings.from_dsn(settings.redis_url)


async def enqueue(job: str, **kwargs: Any) -> None:
    """Queue a job from request code."""
    from arq import create_pool

    pool = await create_pool(_redis_settings())
    try:
        await pool.enqueue_job(job, **kwargs)
    finally:
        await pool.aclose()


# --------------------------------------------------------------------------
# Queued jobs
# --------------------------------------------------------------------------


async def send_message_push(
    ctx: dict, *, user_id: str, sender_name: str, preview: str, thread_id: str
) -> str:
    """Nudge someone who has a message waiting."""
    db: Session = SessionLocal()
    try:
        result = await notify.send_push(
            db,
            user_id=user_id,
            title=sender_name,
            body=preview,
            data={"type": "message", "threadId": thread_id},
            category="messages",
        )
        db.commit()
        return result.detail or ("sent" if result.ok else "not sent")
    finally:
        db.close()


async def transcode_media(ctx: dict, *, asset_id: str) -> str:
    """Encode an uploaded video into MP4 renditions and a poster (ffmpeg).

    Marked `processing` first so a crashed worker leaves a row that says what
    happened rather than one stuck on `uploaded` forever. Anything that is
    not a video (audio, images, PDFs) is ready as uploaded.

    The original stays in the bucket: playback prefers a rendition, and a
    better encoder later can re-run from it.
    """
    db: Session = SessionLocal()
    try:
        asset = db.get(MediaAsset, asset_id)
        if asset is None:
            return "asset gone"
        if asset.status == "ready":
            return "already ready"

        head = storage.head_object(asset.storage_key)
        if head is None:
            asset.status = "failed"
            asset.error = "Object missing from storage"
            db.commit()
            return "missing"

        asset.size_bytes = int(head.get("ContentLength", 0))
        asset.content_type = head.get("ContentType", asset.content_type)

        if not asset.content_type.startswith("video/"):
            asset.status = "ready"
            db.commit()
            return "ready (no encode needed)"

        asset.status = "processing"
        asset.error = ""
        db.commit()

        with tempfile.TemporaryDirectory(prefix="nexly-tx-") as tmp:
            work = Path(tmp)
            src = work / "source"
            try:
                await asyncio.to_thread(storage.download_file, asset.storage_key, str(src))
                probe, renditions, thumb = await asyncio.to_thread(
                    transcode.transcode, src, work
                )
                out: list[dict] = []
                for r in renditions:
                    key = f"renditions/{asset.id}/{r.height}p.mp4"
                    await asyncio.to_thread(storage.upload_file, str(r.path), key, "video/mp4")
                    out.append({"height": r.height, "bitrate": r.bitrate, "key": key})
                poster_key = f"renditions/{asset.id}/poster.jpg"
                await asyncio.to_thread(storage.upload_file, str(thumb), poster_key, "image/jpeg")
            except transcode.TranscodeError as exc:
                # The file itself is the problem: retrying will not help.
                asset.status = "failed"
                asset.error = str(exc)[:1000]
                db.commit()
                log.warning("transcode failed for %s: %s", asset.id, exc)
                return "failed"

        asset.renditions = out
        asset.thumbnail_key = poster_key
        asset.duration_seconds = probe.duration_seconds
        asset.status = "ready"
        db.commit()
        return f"ready ({', '.join(f'{r['height']}p' for r in out)})"
    finally:
        db.close()


async def disburse_payout(ctx: dict, *, payout_id: str) -> str:
    """Send one payout to Fapshi. Queued by a teacher's withdrawal request."""
    db: Session = SessionLocal()
    try:
        return await payouts.disburse(db, payout_id)
    finally:
        db.close()


# --------------------------------------------------------------------------
# Cron jobs
# --------------------------------------------------------------------------


async def send_booking_reminders(ctx: dict) -> str:
    """Remind both sides shortly before a session.

    `NotificationLog` keyed on the lesson id makes a re-run a no-op, so this
    can run every five minutes without buzzing anyone twice.
    """
    db: Session = SessionLocal()
    try:
        now = datetime.now(UTC)
        window_end = now + timedelta(minutes=settings.booking_reminder_lead_minutes)

        due = (
            db.query(Lesson)
            .filter(
                Lesson.starts_at > now,
                Lesson.starts_at <= window_end,
                Lesson.status == "confirmed",
            )
            .all()
        )

        sent = 0
        for lesson in due:
            if lesson.capacity > 1:
                # A group's own `student` is its teacher, as a placeholder.
                recipients = (
                    db.query(User)
                    .join(LessonParticipant, LessonParticipant.user_id == User.id)
                    .filter(
                        LessonParticipant.lesson_id == lesson.id,
                        LessonParticipant.state == "booked",
                    )
                    .all()
                )
            else:
                recipients = [lesson.student]
            if lesson.teacher and lesson.teacher.user:
                recipients.append(lesson.teacher.user)

            for person in recipients:
                if notify.already_sent(
                    db, user_id=person.id, kind="lesson_reminder", dedupe_key=lesson.id
                ):
                    continue

                minutes = max(1, int((lesson.starts_at - now).total_seconds() // 60))
                result = await notify.send_push(
                    db,
                    user_id=person.id,
                    title=(
                        "Your lesson starts soon" if person.locale == "en"
                        else "Votre leçon commence bientôt"
                    ),
                    body=(
                        f"Starting in {minutes} minutes." if person.locale == "en"
                        else f"Début dans {minutes} minutes."
                    ),
                    data={"type": "lesson", "lessonId": lesson.id},
                    category="reminders",
                )
                notify.record(
                    db,
                    user_id=person.id,
                    kind="lesson_reminder",
                    dedupe_key=lesson.id,
                    channel="push",
                    status="sent" if result.ok else "skipped",
                    detail=result.detail,
                )
                sent += 1

        db.commit()
        return f"{sent} reminder(s) for {len(due)} lesson(s)"
    finally:
        db.close()


async def deliver_notifications(ctx: dict) -> str:
    """Push, and email where it matters, everything `events.emit` stored.

    Each row is marked first and sent after: a crash in between loses one
    push, where the other order would send it again every minute.
    """
    db: Session = SessionLocal()
    try:
        now = datetime.now(UTC)
        due = (
            db.query(Notification)
            .filter(
                Notification.delivered_at.is_(None),
                # After a long outage, old news is only shown in the list.
                Notification.created_at >= now - timedelta(hours=12),
            )
            .order_by(Notification.created_at)
            .limit(200)
            .all()
        )
        sent = 0
        for row in due:
            claimed = (
                db.query(Notification)
                .filter(Notification.id == row.id, Notification.delivered_at.is_(None))
                .update({"delivered_at": now}, synchronize_session=False)
            )
            db.commit()
            user = row.user
            if not claimed or user is None or user.deleted_at is not None:
                continue
            locale = "en" if user.locale == "en" else "fr"
            shown = events.render(row, locale, user.timezone)
            try:
                await notify.send_push(
                    db, user_id=user.id, title=shown.title, body=shown.body,
                    data={"type": shown.target, "id": shown.target_id},
                )
                # An address made up for a hidden Apple email goes nowhere.
                if events.KINDS[row.kind].email and not user.email.endswith("@users.nexly.app"):
                    await notify.send_email(
                        to=user.email, subject=shown.title,
                        html=events.email_html(user, shown, locale), text=shown.body,
                    )
                sent += 1
            except Exception:
                log.warning("notification %s not delivered", row.id, exc_info=True)
        db.commit()
        return f"{sent} of {len(due)} delivered"
    finally:
        db.close()


async def close_finished_lessons(ctx: dict) -> str:
    """Complete lessons that ended with both sides present, and refund
    requests whose start passed without an answer from the teacher.

    LiveKit's `room_finished` does the first when the room empties after the
    scheduled end; this catches rooms that emptied a little early, and events
    that never arrived. A lesson only one side joined stays open for an admin.
    """
    db: Session = SessionLocal()
    try:
        now = datetime.now(UTC)
        attended = (
            db.query(Lesson)
            .filter(
                Lesson.status == "confirmed",
                Lesson.starts_at <= now,
                Lesson.teacher_joined_at.is_not(None),
                Lesson.learner_joined_at.is_not(None),
            )
            .all()
        )
        done = sum(lesson_service.complete_if_due(db, x, now) for x in attended)
        unanswered = (
            db.query(Lesson).filter(Lesson.status == "pending", Lesson.starts_at <= now).all()
        )
        expired = 0
        for lesson in unanswered:
            if lesson_service.cancel(db, lesson, allowed=("pending",)):
                expired += 1
                events.emit(
                    db, lesson.student_id, "booking_expired",
                    person=lesson.teacher.name, **events.about(lesson),
                )
        db.commit()
        return f"{done} completed, {expired} request(s) expired"
    finally:
        db.close()


async def settle_ledger(ctx: dict) -> str:
    """Release held earnings once the refund window has passed.

    Released: lessons that completed, and one-to-ones the learner cancelled too
    late (a refunded cancellation has no held entry left). A no-show stays
    "confirmed", so its entry never becomes payable just with time.
    """
    db: Session = SessionLocal()
    try:
        cutoff = datetime.now(UTC) - timedelta(hours=settings.payout_hold_hours)

        held = (
            db.query(LedgerEntry)
            .join(Lesson, LedgerEntry.lesson_id == Lesson.id)
            .filter(
                LedgerEntry.state == "held",
                Lesson.status.in_(("completed", "cancelled")),
                Lesson.starts_at <= cutoff,
            )
            .all()
        )
        for entry in held:
            entry.state = "payable"

        db.commit()
        return f"released {len(held)} entr{'y' if len(held) == 1 else 'ies'}"
    finally:
        db.close()


async def run_payout_batch(ctx: dict) -> str:
    """Weekly automatic payouts through Fapshi.

    Each teacher with a payable balance is paid to their default account, up
    to Fapshi's per-payout cap; the rest waits for next week. Teachers with no
    usable default account are skipped (and keep their balance). Idempotent:
    claimed entries move to "paying", so a second run finds nothing to claim.
    """
    if not fapshi.payouts_configured():
        return "payouts not configured"

    db: Session = SessionLocal()
    try:
        teacher_ids = [
            tid
            for (tid,) in db.query(LedgerEntry.teacher_id)
            .filter(LedgerEntry.state == "payable", LedgerEntry.payout_id.is_(None))
            .distinct()
            .all()
        ]

        created: list[str] = []
        skipped = 0
        for teacher_id in teacher_ids:
            teacher = db.get(Teacher, teacher_id)
            account = (
                db.query(PayoutAccount)
                .filter(PayoutAccount.teacher_id == teacher_id, PayoutAccount.is_default.is_(True))
                .first()
            )
            if teacher is None or account is None or payouts.account_problem(account):
                skipped += 1
                continue
            payout = payouts.claim(
                db, teacher=teacher, account=account, cap_xaf=settings.payout_max_xaf
            )
            if payout is not None:
                created.append(payout.id)
        db.commit()

        total = 0
        for payout_id in created:
            await payouts.disburse(db, payout_id)
            total += db.get(Payout, payout_id).amount_xaf
        return f"{len(created)} payout(s), {total} XAF; {skipped} teacher(s) skipped"
    finally:
        db.close()


async def reconcile_payouts(ctx: dict) -> str:
    """Settle payouts still in flight. Fapshi's webhook is sent once and not
    retried, so this poll is the source of truth, not a fallback."""
    if not fapshi.payouts_configured():
        return "payouts not configured"
    db: Session = SessionLocal()
    try:
        pending = db.query(Payout).filter(Payout.status == "processing").all()
        results = [await payouts.reconcile(db, p) for p in pending]
        paid, failed = results.count("paid"), results.count("failed")
        return f"{len(pending)} checked, {paid} paid, {failed} failed"
    finally:
        db.close()


async def reap_abandoned_uploads(ctx: dict) -> str:
    """Delete upload rows whose bytes never arrived.

    A presigned URL expires in fifteen minutes; a row still `pending` an hour
    later is an upload someone walked away from.
    """
    db: Session = SessionLocal()
    try:
        cutoff = datetime.now(UTC) - timedelta(hours=1)
        stale = (
            db.query(MediaAsset)
            .filter(MediaAsset.status == "pending", MediaAsset.created_at < cutoff)
            .all()
        )
        for asset in stale:
            storage.delete_object(asset.storage_key)
            db.delete(asset)
        db.commit()
        return f"reaped {len(stale)}"
    finally:
        db.close()


async def startup(ctx: dict) -> None:
    log.info("nexly worker ready")


class WorkerSettings:
    redis_settings = _redis_settings()
    on_startup = startup

    functions = [
        send_message_push,
        # An encode can take far longer than the default job timeout. One
        # try: a file ffmpeg rejects will be rejected again.
        func(transcode_media, timeout=settings.transcode_timeout_seconds + 300, max_tries=2),
        # Never retried by Arq: a re-run could pay twice. `disburse` only
        # sends a payout still marked "requested", and reconcile handles the rest.
        func(disburse_payout, max_tries=1),
    ]

    cron_jobs = [
        # Reminders need a tight loop; the dedupe log makes that safe.
        cron(send_booking_reminders, minute={0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55}),
        cron(deliver_notifications, second=0),
        cron(close_finished_lessons, minute={3, 13, 23, 33, 43, 53}),
        cron(settle_ledger, hour={3}, minute=0),
        cron(reap_abandoned_uploads, hour={4}, minute=0),
        # Friday mornings, matching the wallet's "next auto payout".
        cron(run_payout_batch, weekday="fri", hour=6, minute=0),
        cron(reconcile_payouts, minute={2, 12, 22, 32, 42, 52}),
    ]

    # A job that hangs must not hold a worker slot forever.
    job_timeout = 300
    max_tries = 3
