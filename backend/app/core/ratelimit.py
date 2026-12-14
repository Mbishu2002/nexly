"""Fixed-window rate limits for abuse-prone routes.

Counts live in Redis, so the limits hold across API workers. If Redis cannot
be reached, counting falls back to this process's memory and Redis is
retried after `_REDIS_RETRY_SECONDS`. That fallback is per worker, so it is
looser, but a Redis outage then does not take auth down with it.

Use it as a route dependency:

    @router.post("/login", dependencies=[Depends(limit("login", 10, 60))])

`by="ip"` (the default) keys on the client address and fits routes called
before sign-in. `by="user"` keys on the signed-in account and fits routes
where one account can be spread over many addresses.

Client addresses come from `request.client`, so behind a reverse proxy run
uvicorn with `--proxy-headers --forwarded-allow-ips=<proxy ip>`, or every
caller shares the proxy's address and its budget.
"""

# No `from __future__ import annotations`: FastAPI reads the per-user
# dependency's annotation, which names a locally imported type.
import math
import time
from collections.abc import Awaitable, Callable
from typing import Literal

import redis.asyncio as redis
from fastapi import HTTPException, Request, status

from app.core.config import settings

_REDIS_RETRY_SECONDS = 30

# (name, times, seconds), shared by REST and WebSocket message sends.
MESSAGE_LIMIT = ("message", 30, 60)


class _Limiter:
    def __init__(self) -> None:
        self._redis: redis.Redis | None = None
        self._redis_down_until = 0.0
        # key -> (window start, count)
        self._memory: dict[str, tuple[float, int]] = {}

    def reset(self) -> None:
        """Forget every count. For tests."""
        self._memory.clear()

    async def _client(self) -> redis.Redis | None:
        if time.monotonic() < self._redis_down_until:
            return None
        if self._redis is None:
            self._redis = redis.from_url(
                settings.redis_url, socket_connect_timeout=0.25, socket_timeout=0.25
            )
        return self._redis

    async def hit(self, key: str, limit: int, window: int) -> int | None:
        """Count one request. Returns seconds to wait if over the limit, else None."""
        now = time.time()
        bucket = int(now // window)
        full_key = f"rl:{key}:{bucket}"
        retry_after = max(1, math.ceil((bucket + 1) * window - now))

        client = await self._client() if settings.rate_limit_use_redis else None
        if client is not None:
            try:
                pipe = client.pipeline()
                pipe.incr(full_key)
                pipe.expire(full_key, window + 1)
                count, _ = await pipe.execute()
                return retry_after if int(count) > limit else None
            except Exception:
                self._redis_down_until = time.monotonic() + _REDIS_RETRY_SECONDS

        start, count = self._memory.get(full_key, (bucket, 0))
        count += 1
        self._memory[full_key] = (start, count)
        if len(self._memory) > 50_000:
            # Drop windows that have closed so memory stays bounded.
            self._memory = {k: v for k, v in self._memory.items() if v[0] >= bucket}
        return retry_after if count > limit else None


limiter = _Limiter()


def _too_many(retry_after: int) -> HTTPException:
    return HTTPException(
        status.HTTP_429_TOO_MANY_REQUESTS,
        "Too many requests. Try again shortly.",
        headers={"Retry-After": str(retry_after)},
    )


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


async def check(key: str, limit: int, window: int) -> None:
    """Raise 429 if `key` is over `limit` hits per `window` seconds."""
    if not settings.rate_limit_enabled:
        return
    wait = await limiter.hit(key, limit, window)
    if wait is not None:
        raise _too_many(wait)


def limit(
    name: str, times: int, seconds: int, by: Literal["ip", "user"] = "ip"
) -> Callable[..., Awaitable[None]]:
    """A dependency allowing `times` calls per `seconds` per IP or per user."""

    if by == "user":
        from app.api.deps import CurrentUser

        async def per_user(user: CurrentUser) -> None:
            await check(f"{name}:u:{user.id}", times, seconds)

        return per_user

    async def per_ip(request: Request) -> None:
        await check(f"{name}:ip:{client_ip(request)}", times, seconds)

    return per_ip


def limit_body_field(
    name: str, field: str, times: int, seconds: int
) -> Callable[..., Awaitable[None]]:
    """Limit on a JSON body field, e.g. the email on login.

    Stops one account being guessed at from many addresses, which a per-IP
    limit alone does not. Starlette caches the body, so the route still reads it.
    """

    async def per_field(request: Request) -> None:
        try:
            body = await request.json()
        except Exception:
            return
        value = body.get(field) if isinstance(body, dict) else None
        if isinstance(value, str) and value.strip():
            await check(f"{name}:{field}:{value.strip().lower()}", times, seconds)

    return per_field
