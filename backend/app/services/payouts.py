"""Teacher payouts through Fapshi.

The money path, end to end:

1. `claim` attaches whole payable ledger entries to a new `Payout`, up to an
   amount cap. Entries move to "paying" so they cannot be claimed twice.
2. `disburse` sends it. The payout is marked "processing" and committed
   *before* the HTTP call, so a crash mid-request never leaves a payout that
   looks unsent and gets sent again.
3. `reconcile` (cron, plus the Fapshi webhook) asks Fapshi what happened and
   settles: SUCCESSFUL -> paid, FAILED / EXPIRED -> failed, and the entries go
   back to "payable" for the next run.

Fapshi has no idempotency key. The payout's own id travels as Fapshi's
`userId`, so a request whose answer was lost (timeout, crash) is found again
with `transactions_for_user` instead of being re-sent. Nothing here ever
retries a send blindly.
"""

from __future__ import annotations

import base64
import hashlib
import logging
import re
from datetime import UTC, datetime, timedelta

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import LedgerEntry, Payout, PayoutAccount, Teacher
from app.services import events, fapshi, notify

log = logging.getLogger(__name__)

MEDIUM = {"mtn_momo": "mobile money", "orange_money": "orange money"}
LABEL = {"mtn_momo": "MTN Mobile Money", "orange_money": "Orange Money"}

# A request to Fapshi whose answer never came back is looked up after this
# long, and released only if Fapshi has no record of it after `_GIVE_UP`.
_LOOKUP_AFTER = timedelta(minutes=5)
_GIVE_UP = timedelta(minutes=30)


# --------------------------------------------------------------------------
# Numbers
# --------------------------------------------------------------------------


def normalize_number(raw: str) -> str:
    """A Cameroonian mobile number as Fapshi wants it: 9 digits, `6XXXXXXXX`.

    Accepts spaces, dashes, a leading +237 or 00237. Raises ValueError.
    """
    digits = re.sub(r"\D", "", raw or "")
    if digits.startswith("00237"):
        digits = digits[5:]
    elif digits.startswith("237") and len(digits) == 12:
        digits = digits[3:]
    if not re.fullmatch(r"6\d{8}", digits):
        raise ValueError("Enter a Cameroonian mobile number, e.g. 6 71 23 45 67")
    return digits


def mask(number: str) -> str:
    return f"+237 {number[:2]}X XXX {number[-3:]}"


def _fernet() -> Fernet:
    key = settings.payout_number_key
    if not key:
        key = base64.urlsafe_b64encode(hashlib.sha256(settings.secret_key.encode()).digest())
    return Fernet(key)


def encrypt_number(number: str) -> str:
    return _fernet().encrypt(number.encode()).decode()


def decrypt_number(token: str | None) -> str | None:
    if not token:
        return None
    try:
        return _fernet().decrypt(token.encode()).decode()
    except InvalidToken:
        # The key changed since this was stored. The account must be re-added.
        log.error("payout number cannot be decrypted; was PAYOUT_NUMBER_KEY rotated?")
        return None


def account_ready_at(account: PayoutAccount) -> datetime:
    """When a newly added account may first receive money."""
    created = account.created_at
    if created.tzinfo is None:
        created = created.replace(tzinfo=UTC)
    return created + timedelta(hours=settings.payout_new_account_hold_hours)


def account_problem(account: PayoutAccount, now: datetime | None = None) -> str | None:
    """Why this account cannot be paid right now, or None."""
    if not account.is_verified:
        return "Payout account is not verified"
    if not account.number_encrypted:
        return "Add this payout account again: its full number is missing"
    if (now or datetime.now(UTC)) < account_ready_at(account):
        return "A new payout account can receive money 48 hours after it is added"
    return None


# --------------------------------------------------------------------------
# Ledger
# --------------------------------------------------------------------------


def claim(
    db: Session, *, teacher: Teacher, account: PayoutAccount, cap_xaf: int
) -> Payout | None:
    """Attach the oldest payable entries that fit under `cap_xaf`.

    Only whole entries: a payout is always the exact sum of the ledger rows
    behind it, so the books never carry a fractional, unexplained balance.
    Returns None when nothing fits (or the total is under Fapshi's minimum).
    The caller commits.
    """
    entries = (
        db.query(LedgerEntry)
        .filter(
            LedgerEntry.teacher_id == teacher.id,
            LedgerEntry.state == "payable",
            LedgerEntry.payout_id.is_(None),
        )
        .order_by(LedgerEntry.created_at)
        .with_for_update()
        .all()
    )
    cap = min(cap_xaf, settings.payout_max_xaf)
    chosen: list[LedgerEntry] = []
    total = 0
    for entry in entries:
        if total + entry.teacher_payable_xaf <= cap:
            chosen.append(entry)
            total += entry.teacher_payable_xaf
    if not chosen or total < settings.payout_min_xaf:
        return None

    payout = Payout(
        teacher_id=teacher.id,
        account_id=account.id,
        amount_xaf=total,
        destination=account.provider,
        destination_number=account.masked_number,
        status="requested",
    )
    db.add(payout)
    db.flush()
    for entry in chosen:
        entry.state = "paying"
        entry.payout_id = payout.id
    return payout


def _entries(db: Session, payout: Payout) -> list[LedgerEntry]:
    return db.query(LedgerEntry).filter(LedgerEntry.payout_id == payout.id).all()


def _settle(db: Session, payout: Payout) -> None:
    payout.status = "paid"
    payout.error = ""
    for entry in _entries(db, payout):
        entry.state = "paid"


def _release(db: Session, payout: Payout, reason: str) -> None:
    """The money did not go out: free the entries for the next payout."""
    payout.status = "failed"
    payout.error = reason[:500]
    for entry in _entries(db, payout):
        entry.state = "payable"
        entry.payout_id = None


async def _tell_teacher(db: Session, payout: Payout) -> None:
    """Push the outcome. Transactional, so no mute switch; never raises."""
    teacher = db.get(Teacher, payout.teacher_id)
    if teacher is None or teacher.user_id is None:
        return
    amount = f"{payout.amount_xaf:,}".replace(",", " ")
    if payout.status == "paid":
        title = "Payout sent"
        body = f"{amount} XAF is on its way to {payout.destination_number}."
    else:
        title = "Payout failed"
        body = f"{amount} XAF is back in your balance. Check your payout account."
    events.emit(
        db, teacher.user_id, f"payout_{payout.status}", delivered=True,
        id=payout.id, amount=payout.amount_xaf, note=payout.destination_number,
    )
    db.commit()
    try:
        await notify.send_push(
            db, user_id=teacher.user_id, title=title, body=body,
            data={"type": "payout", "payoutId": payout.id},
        )
    except Exception:
        log.warning("payout push failed for %s", payout.id, exc_info=True)


# --------------------------------------------------------------------------
# Fapshi
# --------------------------------------------------------------------------


async def disburse(db: Session, payout_id: str) -> str:
    """Send one payout. Safe to call twice: only a "requested" payout is sent."""
    # Claim the send with a conditional update, so two workers racing on the
    # same payout cannot both get past this line.
    claimed = (
        db.query(Payout)
        .filter(Payout.id == payout_id, Payout.status == "requested")
        .update({"status": "processing", "sent_at": datetime.now(UTC)})
    )
    db.commit()
    if not claimed:
        return "not requested"

    payout = db.get(Payout, payout_id)
    account = db.get(PayoutAccount, payout.account_id) if payout.account_id else None
    number = decrypt_number(account.number_encrypted) if account else None
    if account is None or number is None:
        _release(db, payout, "Payout account removed or unreadable")
        db.commit()
        return "failed (no account)"

    teacher = db.get(Teacher, payout.teacher_id)
    try:
        result = await fapshi.initiate_payout(
            amount_xaf=payout.amount_xaf,
            phone=number,
            medium=MEDIUM.get(account.provider, "mobile money"),
            name=teacher.name if teacher else "",
            user_id=payout.id,
            external_id=payout.id,
            message=f"Nexly payout WD-{payout.id[:8].upper()}",
        )
    except fapshi.FapshiRejected as exc:
        # Fapshi answered no: nothing left the payout balance.
        _release(db, payout, str(exc))
        db.commit()
        log.warning("payout %s refused: %s", payout.id, exc)
        await _tell_teacher(db, payout)
        return "failed (refused)"
    except Exception as exc:
        # Unknown outcome. Leave it processing; reconcile finds it by userId.
        payout.error = f"No answer from Fapshi: {exc}"[:500]
        db.commit()
        log.warning("payout %s outcome unknown: %s", payout.id, exc)
        return "processing (unknown)"

    payout.provider_ref = result.get("transId")
    payout.error = ""
    db.commit()
    return "processing"


async def reconcile(db: Session, payout: Payout) -> str:
    """Ask Fapshi where a processing payout stands and settle it if final."""
    if payout.status != "processing":
        return payout.status

    now = datetime.now(UTC)
    sent_at = payout.sent_at or payout.created_at
    if sent_at.tzinfo is None:
        sent_at = sent_at.replace(tzinfo=UTC)

    if not payout.provider_ref:
        # The send's answer was lost. Has Fapshi got it under our userId?
        if now - sent_at < _LOOKUP_AFTER:
            return "processing"
        try:
            found = await fapshi.transactions_for_user(payout.id)
        except Exception as exc:
            log.warning("payout %s lookup failed: %s", payout.id, exc)
            return "processing"
        if found:
            payout.provider_ref = found[0]["transId"]
            db.commit()
        elif now - sent_at >= _GIVE_UP:
            _release(db, payout, "Fapshi has no record of this payout")
            db.commit()
            await _tell_teacher(db, payout)
            return "failed"
        else:
            return "processing"

    try:
        truth = await fapshi.payout_status(payout.provider_ref)
    except Exception as exc:
        log.warning("payout %s status failed: %s", payout.id, exc)
        return "processing"

    state = str(truth.get("status", "")).upper()
    if state == "SUCCESSFUL":
        _settle(db, payout)
    elif state in {"FAILED", "EXPIRED"}:
        _release(db, payout, truth.get("reason") or f"Fapshi status {state}")
    else:
        return "processing"
    db.commit()
    await _tell_teacher(db, payout)
    return payout.status
