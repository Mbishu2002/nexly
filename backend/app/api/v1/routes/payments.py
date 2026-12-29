"""Web-only checkout and the Fapshi webhook.

Nothing here is reachable from the mobile app, and nothing here should ever be
linked to from it. Every route lives under /v1/web or /v1/webhooks so the split
is obvious in logs, in the router table, and to anyone reviewing the app
against Apple's in-app purchase rules.
"""

import json
import uuid
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from fastapi.responses import Response
from sqlalchemy import update
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, DbSession, OptionalUser
from app.core.config import settings
from app.core.ratelimit import limit
from app.models import Payment, Payout, User
from app.core.security import read_link, sign_link
from app.schemas import (
    CheckoutIn,
    CheckoutOut,
    PackageOut,
    PaymentRow,
    PaymentStatusOut,
    StatementLink,
)
from app.services import events, fapshi
from app.services.pdf import text_pdf
from app.services.pricing import PACKAGES, TRIAL

router = APIRouter(tags=["payments (web only)"])

# Fapshi's states that will not change again.
FINAL = frozenset({"successful", "failed", "expired"})


def apply_status(db: Session, payment: Payment, truth: dict) -> None:
    """Record Fapshi's answer for `payment` and grant credits exactly once.

    The webhook and the return page's polling can both land at the same
    moment. The conditional UPDATE means only the one that actually moves the
    row to "successful" adds the credits. Does not commit.
    """
    new_status = str(truth.get("status", "pending")).lower()
    payment.raw_payload = truth
    if new_status == "successful":
        moved = db.execute(
            update(Payment)
            .where(Payment.id == payment.id, Payment.status != "successful")
            .values(status="successful", raw_payload=truth)
        ).rowcount
        if moved:
            db.execute(
                update(User)
                .where(User.id == payment.user_id)
                .values(pass_credits=User.pass_credits + payment.credits)
            )
            events.emit(db, payment.user_id, "credits_added", count=payment.credits)
        db.refresh(payment)
    elif payment.status != "successful":
        # Never step back from a success, whatever arrives later.
        payment.status = new_status


def _trial_used(db: Session, user: User) -> bool:
    """The trial is the only one-credit package, so credits identify it."""
    return (
        db.query(Payment.id)
        .filter(
            Payment.user_id == user.id,
            Payment.status == "successful",
            Payment.credits == PACKAGES[TRIAL]["credits"],
        )
        .first()
        is not None
    )


@router.get("/web/packages", response_model=list[PackageOut])
def list_packages(db: DbSession, user: OptionalUser) -> list[PackageOut]:
    """Lesson packages and their prices, for the website's checkout page.
    The trial is left out for someone who has already had theirs."""
    hide_trial = user is not None and _trial_used(db, user)
    return [
        PackageOut(id=pid, credits=p["credits"], amountXaf=p["amount_xaf"])
        for pid, p in PACKAGES.items()
        if not (pid == TRIAL and hide_trial)
    ]


@router.post(
    "/web/checkout",
    response_model=CheckoutOut,
    dependencies=[Depends(limit("checkout", 10, 600, by="user"))],
)
async def start_checkout(body: CheckoutIn, db: DbSession, user: CurrentUser) -> CheckoutOut:
    package = PACKAGES.get(body.packageId)
    if package is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Unknown package")
    if body.packageId == TRIAL and _trial_used(db, user):
        raise HTTPException(status.HTTP_409_CONFLICT, "The trial can only be bought once")

    payment = Payment(
        user_id=user.id,
        provider="fapshi",
        # Replaced with Fapshi's transId once it answers; unique until then,
        # even for two checkouts of the same package started together.
        provider_ref=f"pending-{uuid.uuid4().hex}",
        amount_xaf=package["amount_xaf"],
        credits=package["credits"],
    )
    db.add(payment)
    db.flush()

    try:
        result = await fapshi.initiate_payment(
            amount_xaf=package["amount_xaf"],
            phone=body.phone,
            email=user.email,
            external_id=payment.id,
            # Fapshi sends the payer back here; the page then polls the status.
            redirect_url=f"{settings.web_base_url.rstrip('/')}/checkout/return?payment={payment.id}",
        )
    except fapshi.FapshiError as exc:
        db.rollback()
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"Payment provider error: {exc}") from exc

    payment.provider_ref = result.get("transId", payment.provider_ref)
    payment.raw_payload = result
    db.commit()

    return CheckoutOut(
        paymentId=payment.id,
        paymentUrl=result.get("link", ""),
        status=payment.status,
    )


@router.post("/webhooks/fapshi", status_code=status.HTTP_200_OK)
async def fapshi_webhook(
    request: Request,
    db: DbSession,
    x_wh_secret: str | None = Header(default=None, alias="x-wh-secret"),
) -> dict[str, str]:
    raw = await request.body()

    if not settings.fapshi_webhook_secret and settings.env != "local":
        # Refuse to run unauthenticated outside local development.
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Webhook secret is not configured"
        )
    if not fapshi.verify_webhook_secret(x_wh_secret):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Bad webhook secret")

    body = json.loads(raw or b"{}")
    trans_id = body.get("transId")
    if not trans_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Missing transId")

    payment = db.query(Payment).filter(Payment.provider_ref == trans_id).one_or_none()
    if payment is None:
        # Not a purchase: maybe a teacher payout changing state.
        payout = db.query(Payout).filter(Payout.provider_ref == trans_id).one_or_none()
        if payout is not None:
            from app.services import payouts

            return {"status": await payouts.reconcile(db, payout)}
        # 200: Fapshi does not retry, and this is nothing we will recognise.
        return {"status": "ignored"}

    # The callback only says "something changed" -- ask Fapshi what the truth
    # is rather than trusting an amount or status from the request body.
    # Credits are granted exactly once, however many times this fires: Fapshi
    # may deliver the same event more than once (see apply_status).
    truth = await fapshi.get_payment_status(trans_id)
    apply_status(db, payment, truth)
    db.commit()
    return {"status": payment.status}


@router.get("/web/payments", response_model=list[PaymentRow])
def list_payments(db: DbSession, user: CurrentUser) -> list[PaymentRow]:
    """What this account has bought, newest first. Checkouts that never
    reached Fapshi are left out: nothing was ever asked of the payer."""
    rows = (
        db.query(Payment)
        .filter(Payment.user_id == user.id, ~Payment.provider_ref.startswith("pending-"))
        .order_by(Payment.created_at.desc())
        .limit(100)
        .all()
    )
    tz = ZoneInfo(user.timezone)
    return [
        PaymentRow(
            id=p.id,
            date=p.created_at.astimezone(tz).date().isoformat(),
            credits=p.credits,
            amountXaf=p.amount_xaf,
            # Fapshi also says "created" before the payer has done anything.
            status=p.status if p.status in FINAL else "pending",
        )
        for p in rows
    ]


RECEIPT_TTL_SECONDS = 300


@router.post("/web/payments/{payment_id}/receipt", response_model=StatementLink)
def receipt_link(
    payment_id: str, request: Request, db: DbSession, user: CurrentUser
) -> StatementLink:
    """A short-lived link: a browser opening a PDF cannot send the token."""
    payment = db.get(Payment, payment_id)
    if payment is None or payment.user_id != user.id or payment.status != "successful":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Payment not found")
    token = sign_link("receipt", {"pid": payment.id}, RECEIPT_TTL_SECONDS)
    return StatementLink(
        url=str(request.url_for("receipt_pdf", token=token)), expiresIn=RECEIPT_TTL_SECONDS
    )


@router.get("/web/receipts/{token}", name="receipt_pdf", include_in_schema=False)
def receipt_pdf(token: str, db: DbSession) -> Response:
    claims = read_link(token, "receipt")
    payment = db.get(Payment, claims.get("pid", "")) if claims else None
    if payment is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Link expired")
    user = db.get(User, payment.user_id)
    amount = f"{payment.amount_xaf:,}".replace(",", " ")
    ref = f"NX-{payment.id[:8].upper()}"
    pdf = text_pdf(
        [
            "Nexly - Reçu / Receipt",
            "",
            f"Reçu / Receipt:       {ref}",
            f"Date:                 {payment.created_at.date().isoformat()}",
            f"Client / Customer:    {user.name if user else ''}",
            f"Fapshi:               {payment.provider_ref}",
            "",
            f"Leçons / Lessons:     {payment.credits}",
            f"Total payé / paid:    {amount} FCFA",
        ]
    )
    return Response(
        pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'inline; filename="nexly-{ref}.pdf"',
            "Cache-Control": "no-store",
        },
    )


@router.get(
    "/web/payments/{payment_id}",
    response_model=PaymentStatusOut,
    dependencies=[Depends(limit("payment-status", 60, 60, by="user"))],
)
async def payment_status(payment_id: str, db: DbSession, user: CurrentUser) -> PaymentStatusOut:
    """Where a purchase stands, for the page Fapshi sends the payer back to.

    While it is still open, this asks Fapshi directly too, so the credits
    arrive even if the webhook is slow or never comes.
    """
    payment = db.get(Payment, payment_id)
    if payment is None or payment.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Payment not found")

    if payment.status not in FINAL and not payment.provider_ref.startswith("pending-"):
        try:
            truth = await fapshi.get_payment_status(payment.provider_ref)
        except fapshi.FapshiError:
            truth = None  # Answer with what we know; the webhook still counts.
        if truth is not None:
            apply_status(db, payment, truth)
            db.commit()

    db.refresh(user)
    return PaymentStatusOut(
        paymentId=payment.id,
        status=payment.status,
        credits=payment.credits,
        amountXaf=payment.amount_xaf,
        passCredits=user.pass_credits,
    )
