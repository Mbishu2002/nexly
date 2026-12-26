"""LiveKit access tokens for the live classroom.

A LiveKit join token is a JWT signed with the project's API secret, carrying a
`video` grant that names the room and what the holder may do in it. We mint it
here rather than pulling in the SDK, because signing is the only server-side
operation the booking flow needs.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
from datetime import UTC, datetime, timedelta

from jose import JWTError, jwt

from app.core.config import settings


class LiveKitNotConfigured(RuntimeError):
    pass


def room_name_for_lesson(lesson_id: str) -> str:
    return f"lesson-{lesson_id}"


def create_join_token(
    *,
    room: str,
    identity: str,
    display_name: str,
    can_publish: bool = True,
    ttl_minutes: int = 120,
) -> str:
    if not settings.livekit_api_key or not settings.livekit_api_secret:
        raise LiveKitNotConfigured("LIVEKIT_API_KEY / LIVEKIT_API_SECRET are not set")

    now = datetime.now(UTC)
    claims = {
        "iss": settings.livekit_api_key,
        "sub": identity,
        "name": display_name,
        "nbf": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=ttl_minutes)).timestamp()),
        "video": {
            "room": room,
            "roomJoin": True,
            "canPublish": can_publish,
            "canSubscribe": True,
            "canPublishData": True,
        },
    }
    return jwt.encode(claims, settings.livekit_api_secret, algorithm="HS256")


def verify_webhook(raw_body: bytes, authorization: str | None) -> bool:
    """Whether a webhook call really came from our LiveKit server.

    LiveKit puts a JWT in `Authorization`, signed with the API secret and
    issued by the API key, whose `sha256` claim is the base64 digest of the
    body. The webhook releases teacher money, so there is no unsigned path,
    not even locally: the dev server signs its calls too.
    """
    if not settings.livekit_api_key or not settings.livekit_api_secret:
        raise LiveKitNotConfigured("LIVEKIT_API_KEY / LIVEKIT_API_SECRET are not set")
    token = (authorization or "").removeprefix("Bearer ").strip()
    try:
        claims = jwt.decode(
            token,
            settings.livekit_api_secret,
            algorithms=["HS256"],
            issuer=settings.livekit_api_key,
            options={"require_exp": True, "require_iss": True, "leeway": 60},
        )
    except JWTError:
        return False
    digest = base64.b64encode(hashlib.sha256(raw_body).digest()).decode()
    return hmac.compare_digest(digest.encode(), str(claims.get("sha256", "")).encode())
