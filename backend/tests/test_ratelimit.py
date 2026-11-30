"""Rate limits on abuse-prone routes (app/core/ratelimit.py)."""

import pytest

from app.core.config import settings
from app.core.ratelimit import MESSAGE_LIMIT


def test_login_is_limited_per_email_across_addresses(client, seed):
    body = {"email": "Franck@nexly.dev", "password": "wrong password"}
    for _ in range(10):
        assert client.post("/v1/auth/login", json=body).status_code == 401
    # Different casing, same account: still counted together.
    res = client.post("/v1/auth/login", json={**body, "email": "franck@NEXLY.dev"})
    assert res.status_code == 429
    assert int(res.headers["Retry-After"]) >= 1

    # Another account is unaffected.
    other = client.post("/v1/auth/login", json={"email": "someone@nexly.dev", "password": "x" * 10})
    assert other.status_code == 401


def test_register_is_limited_per_address(client, seed):
    codes = [
        client.post(
            "/v1/auth/register",
            json={"email": f"u{i}@example.com", "password": "long enough pw", "name": "U"},
        ).status_code
        for i in range(21)
    ]
    assert codes[:20] == [201] * 20 and codes[20] == 429


def test_messages_are_limited_per_user(client, db, seed, as_student):
    from app.models import Thread

    thread = db.query(Thread).filter(Thread.student_id == "u-student").first()
    if thread is None:
        pytest.skip("seed has no thread for the student")
    _, times, _ = MESSAGE_LIMIT
    url = f"/v1/me/threads/{thread.id}/messages"
    for _ in range(times):
        assert client.post(url, json={"text": "hello"}, headers=as_student).status_code == 201
    assert client.post(url, json={"text": "hello"}, headers=as_student).status_code == 429


def test_limits_can_be_switched_off(client, seed, monkeypatch):
    monkeypatch.setattr(settings, "rate_limit_enabled", False)
    body = {"email": "franck@nexly.dev", "password": "wrong password"}
    assert all(client.post("/v1/auth/login", json=body).status_code == 401 for _ in range(15))
