"""Fapshi mobile-money client.

Collections are reached only from the WEB checkout flow and the webhook. The
mobile apps never call these endpoints, never see a price, and never link to a
payment page -- that is what keeps the iOS build outside Apple's in-app
purchase rules (architecture plan, section 6).

Payouts (teacher withdrawals) go through a *separate* Fapshi service with its
own `apiuser` / `apikey` and its own balance; a service with payouts enabled
can no longer collect. Fapshi authenticates with that header pair rather than
a bearer token.
"""

from __future__ import annotations

import hmac
from typing import Any

import httpx

from app.core.config import settings


class FapshiError(RuntimeError):
    pass


class FapshiRejected(FapshiError):
    """Fapshi answered and said no (4xx). Nothing was sent; safe to release."""


def _headers() -> dict[str, str]:
    return {
        "apiuser": settings.fapshi_api_user,
        "apikey": settings.fapshi_api_key,
        "Content-Type": "application/json",
    }


def _payout_headers() -> dict[str, str]:
    return {
        "apiuser": settings.fapshi_payout_api_user,
        "apikey": settings.fapshi_payout_api_key,
        "Content-Type": "application/json",
    }


def payouts_configured() -> bool:
    return bool(settings.fapshi_payout_api_user and settings.fapshi_payout_api_key)


async def initiate_payment(
    *,
    amount_xaf: int,
    phone: str,
    email: str,
    external_id: str,
    redirect_url: str | None = None,
) -> dict[str, Any]:
    """Create a payment and return Fapshi's `{transId, link, ...}`.

    `external_id` is our own Payment row id, echoed back on the webhook so a
    callback can be matched to a purchase without trusting the amount.
    """
    if not settings.fapshi_api_key:
        raise FapshiError("FAPSHI_API_KEY is not configured")

    payload: dict[str, Any] = {
        "amount": amount_xaf,
        "phone": phone,
        "email": email,
        "externalId": external_id,
        "message": "Nexly lesson package",
    }
    if redirect_url:
        payload["redirectUrl"] = redirect_url

    async with httpx.AsyncClient(base_url=settings.fapshi_base_url, timeout=30) as client:
        res = await client.post("/initiate-pay", json=payload, headers=_headers())

    if res.status_code >= 400:
        raise FapshiError(f"Fapshi returned {res.status_code}: {res.text}")
    return res.json()


async def get_payment_status(trans_id: str) -> dict[str, Any]:
    """Authoritative status lookup.

    Always call this from the webhook instead of trusting the POSTed body:
    the callback is just a nudge telling us something changed.
    """
    async with httpx.AsyncClient(base_url=settings.fapshi_base_url, timeout=30) as client:
        res = await client.get(f"/payment-status/{trans_id}", headers=_headers())

    if res.status_code >= 400:
        raise FapshiError(f"Fapshi returned {res.status_code}: {res.text}")
    return res.json()


async def initiate_payout(
    *,
    amount_xaf: int,
    phone: str,
    medium: str,
    name: str,
    user_id: str,
    external_id: str,
    message: str,
) -> dict[str, Any]:
    """Send money to a mobile-money number. Returns `{transId, message, ...}`.

    Fapshi has no idempotency key: the same request twice pays twice. So the
    caller passes its own payout id as `userId`, and after a timeout looks the
    payout up with `transactions_for_user` before anything is retried.

    Raises `FapshiRejected` when Fapshi answers 4xx (nothing was sent) and
    plain `FapshiError` / `httpx` errors when the outcome is unknown.
    """
    if not payouts_configured():
        raise FapshiRejected("FAPSHI_PAYOUT_API_USER / KEY are not configured")

    payload = {
        "amount": amount_xaf,
        "phone": phone,
        "medium": medium,
        "name": name[:100],
        "userId": user_id,
        "externalId": external_id,
        "message": message[:120],
    }
    async with httpx.AsyncClient(base_url=settings.fapshi_base_url, timeout=60) as client:
        res = await client.post("/payout", json=payload, headers=_payout_headers())

    if 400 <= res.status_code < 500:
        raise FapshiRejected(f"Fapshi refused the payout ({res.status_code}): {res.text[:300]}")
    if res.status_code >= 500:
        raise FapshiError(f"Fapshi returned {res.status_code}: {res.text[:300]}")
    return res.json()


async def payout_status(trans_id: str) -> dict[str, Any]:
    """Status of a payout, from the payout service's own credentials.

    `status` is one of CREATED, PENDING, SUCCESSFUL, FAILED, EXPIRED.
    """
    async with httpx.AsyncClient(base_url=settings.fapshi_base_url, timeout=30) as client:
        res = await client.get(f"/payment-status/{trans_id}", headers=_payout_headers())
    if res.status_code >= 400:
        raise FapshiError(f"Fapshi returned {res.status_code}: {res.text[:300]}")
    return res.json()


async def transactions_for_user(user_id: str) -> list[dict[str, Any]]:
    """Every transaction Fapshi holds under our `userId` (one payout id)."""
    async with httpx.AsyncClient(base_url=settings.fapshi_base_url, timeout=30) as client:
        res = await client.get(f"/transaction/{user_id}", headers=_payout_headers())
    if res.status_code == 404:
        return []
    if res.status_code >= 400:
        raise FapshiError(f"Fapshi returned {res.status_code}: {res.text[:300]}")
    body = res.json()
    if isinstance(body, dict):
        body = body.get("transactions") or body.get("data") or [body]
    return [t for t in body if isinstance(t, dict) and t.get("transId")]


def verify_webhook_secret(header_value: str | None) -> bool:
    """Fapshi sends the dashboard's webhook secret verbatim in `x-wh-secret`.

    Not an HMAC: the same static value on every call, compared in constant
    time. Returns True when no secret is configured so local development
    works; `app.api.v1.routes.payments` refuses that outside `env=local`.
    """
    if not settings.fapshi_webhook_secret:
        return True
    if not header_value:
        return False
    return hmac.compare_digest(settings.fapshi_webhook_secret, header_value)
