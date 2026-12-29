"""Admin dashboard API (routes/admin.py)."""

import pytest

from app.core.security import hash_password
from app.models import (
    AdminAction,
    MediaAsset,
    ModerationFlag,
    Payment,
    Payout,
    Report,
    Teacher,
    TeacherApplication,
    User,
)
from app.services import fapshi, payouts
from tests.conftest import auth

BASE = "/v1/admin"


@pytest.fixture(name="as_admin")
def as_admin_fixture(db, seed):
    db.add(
        User(
            id="u-admin",
            email="admin@example.com",
            name="Aïcha Admin",
            password_hash=hash_password("correct horse battery"),
            is_admin=True,
        )
    )
    db.commit()
    return auth("u-admin")


def _audit(db, action):
    db.expire_all()
    return db.query(AdminAction).filter(AdminAction.action == action).all()


def test_admins_only(client, seed, as_student, as_admin):
    assert client.get(f"{BASE}/users").status_code == 401
    assert client.get(f"{BASE}/users", headers=as_student).status_code == 403
    me = client.get(f"{BASE}/me", headers=as_admin).json()
    assert me["name"] == "Aïcha Admin"
    for path in ("users", "queue", "applications", "payouts", "payments", "audit"):
        assert client.get(f"{BASE}/{path}", headers=as_admin).status_code == 200, path


def test_users_list_roles(client, as_admin):
    users = {u["id"]: u for u in client.get(f"{BASE}/users", headers=as_admin).json()}
    assert users["u-student"]["role"] == "learner"
    assert users["u-teacher"]["role"] == "teacher"
    assert users["u-teacher"]["city"] == "Yaoundé"
    assert users["u-admin"]["role"] == "admin"


def test_resolve_report_and_suspend(client, db, as_admin, as_student, as_teacher):
    db.add(
        Report(
            id="rep-1",
            reporter_id="u-student",
            reported_user_id="u-teacher",
            reason="scam",
            detail="Asked me to pay by MoMo directly.",
        )
    )
    db.commit()

    queue = client.get(f"{BASE}/queue", headers=as_admin).json()
    item = next(q for q in queue if q["id"] == "rep-1")
    assert item["kind"] == "report" and item["status"] == "open"
    assert item["reportedUserId"] == "u-teacher"

    url = f"{BASE}/queue/rep-1/resolve"
    # A note is required.
    assert (
        client.post(url, json={"outcome": "actioned", "note": ""}, headers=as_admin).status_code
        == 422
    )
    res = client.post(
        url,
        json={"outcome": "actioned", "note": "Confirmed in the chat.", "suspendUser": True},
        headers=as_admin,
    )
    assert res.status_code == 200
    assert (
        client.post(
            url, json={"outcome": "dismissed", "note": "again"}, headers=as_admin
        ).status_code
        == 409
    )

    db.expire_all()
    report = db.get(Report, "rep-1")
    assert report.status == "actioned" and report.resolved_by_id == "u-admin"
    assert db.get(User, "u-teacher").is_suspended
    # A suspended teacher leaves search, and their token stops working.
    assert db.get(Teacher, "henriette-mbassi").is_published is False
    assert client.get("/v1/me/courses", headers=as_teacher).status_code == 403
    assert len(_audit(db, "queue.actioned")) == 1
    assert _audit(db, "user.suspended")[0].note == "Confirmed in the chat."

    listed = next(
        q for q in client.get(f"{BASE}/queue", headers=as_admin).json() if q["id"] == "rep-1"
    )
    assert listed["resolvedBy"] == "Aïcha Admin" and listed["note"] == "Confirmed in the chat."
    users = {u["id"]: u for u in client.get(f"{BASE}/users", headers=as_admin).json()}
    assert users["u-teacher"]["suspendedNote"] == "Confirmed in the chat."

    # Reopen, then reinstate.
    assert client.post(f"{BASE}/queue/rep-1/reopen", headers=as_admin).status_code == 200
    db.expire_all()
    assert db.get(Report, "rep-1").status == "open"
    res = client.post(
        f"{BASE}/users/u-teacher/suspension",
        json={"suspended": False, "note": "Appeal accepted."},
        headers=as_admin,
    )
    assert res.status_code == 200
    db.expire_all()
    assert not db.get(User, "u-teacher").is_suspended
    assert db.get(Teacher, "henriette-mbassi").is_published is True


def test_flag_quotes_the_message(client, db, as_admin):
    db.add(
        ModerationFlag(
            id="flag-1",
            subject_type="message",
            subject_id="gone",
            user_id="u-student",
            category="contact_exchange",
            score=0.6,
            detail="whatsapp",
        )
    )
    db.commit()
    item = next(
        q for q in client.get(f"{BASE}/queue", headers=as_admin).json() if q["id"] == "flag-1"
    )
    assert item["kind"] == "flag" and item["excerpt"] == "Matched: whatsapp"
    res = client.post(
        f"{BASE}/queue/flag-1/resolve",
        json={"outcome": "dismissed", "note": "Talking about the app."},
        headers=as_admin,
    )
    assert res.status_code == 200
    db.expire_all()
    flag = db.get(ModerationFlag, "flag-1")
    assert flag.status == "dismissed" and flag.resolved_at is not None


def test_cannot_suspend_self_or_admins(client, as_admin):
    body = {"suspended": True, "note": "testing this"}
    assert (
        client.post(f"{BASE}/users/u-admin/suspension", json=body, headers=as_admin).status_code
        == 409
    )
    assert (
        client.post(f"{BASE}/users/nobody/suspension", json=body, headers=as_admin).status_code
        == 404
    )


def test_application_review(client, db, as_admin):
    db.add(
        TeacherApplication(
            id="app-1",
            user_id="u-student",
            status="pending",
            languages=[{"slug": "bassa", "name": "Bassa", "level": "native"}],
            profile={"headline": "Bassa for families", "bio": "I teach.", "city": "Edéa"},
        )
    )
    db.commit()
    url = f"{BASE}/applications/app-1/review"

    listed = client.get(f"{BASE}/applications", headers=as_admin).json()
    assert listed[0]["languages"] == ["Bassa"] and listed[0]["introVideoSeconds"] is None

    # No intro video: cannot approve. A rejection needs a reason.
    assert client.post(url, json={"approve": True}, headers=as_admin).status_code == 409
    assert (
        client.post(url, json={"approve": False, "note": ""}, headers=as_admin).status_code == 422
    )

    db.add(
        MediaAsset(
            id="vid-1",
            owner_id="u-student",
            kind="lesson_intro",
            storage_key="intro/u-student/vid.mp4",
            status="ready",
            duration_seconds=75,
        )
    )
    db.get(TeacherApplication, "app-1").intro_video_url = "vid-1"
    db.commit()
    assert (
        client.post(
            url,
            json={"approve": True, "note": "ID checked.", "rateXaf": 7000},
            headers=as_admin,
        ).status_code
        == 200
    )

    db.expire_all()
    assert db.get(TeacherApplication, "app-1").status == "approved"
    teacher = db.query(Teacher).filter(Teacher.user_id == "u-student").one()
    assert teacher.is_listed and teacher.is_verified and teacher.languages == ["bassa"]
    assert teacher.headline_en == "Bassa for families" and teacher.rate_xaf == 7000
    assert teacher.skills[0]["level_en"] == "Native"
    assert teacher.intro_video_url == "r2:intro/u-student/vid.mp4"
    assert db.get(User, "u-student").is_teacher
    reviewed = client.get(f"{BASE}/applications", headers=as_admin).json()[0]
    assert reviewed["reviewedBy"] == "Aïcha Admin" and reviewed["introVideoSeconds"] == 75
    assert client.post(url, json={"approve": True}, headers=as_admin).status_code == 409


def test_payment_check_grants_credits_once(client, db, as_admin, monkeypatch):
    db.add(
        Payment(id="pay-1", user_id="u-student", provider_ref="tx-9", amount_xaf=30000, credits=5)
    )
    db.commit()
    before = db.get(User, "u-student").pass_credits

    async def lookup(ref):
        return {"transId": ref, "status": "SUCCESSFUL"}

    monkeypatch.setattr(fapshi, "get_payment_status", lookup)
    res = client.post(f"{BASE}/payments/pay-1/check", headers=as_admin)
    assert res.status_code == 200 and res.json()["status"] == "successful"
    assert res.json()["packageId"] == "pack5"
    db.expire_all()
    assert db.get(User, "u-student").pass_credits == before + 5
    # Final now: nothing more to ask.
    assert client.post(f"{BASE}/payments/pay-1/check", headers=as_admin).status_code == 409


def test_send_payout_now(client, db, as_admin, monkeypatch):
    db.add(
        Payout(
            id="po-1",
            teacher_id="henriette-mbassi",
            amount_xaf=20000,
            destination="mtn_momo",
            destination_number="6** ** ** 41",
        )
    )
    db.commit()
    sent = []

    async def disburse(_db, payout_id):
        sent.append(payout_id)
        return "processing"

    monkeypatch.setattr(fapshi, "payouts_configured", lambda: True)
    monkeypatch.setattr(payouts, "disburse", disburse)

    listed = client.get(f"{BASE}/payouts", headers=as_admin).json()
    assert listed[0]["teacherId"] == "u-teacher"
    res = client.post(f"{BASE}/payouts/po-1/send", headers=as_admin)
    assert res.status_code == 200 and res.json()["detail"] == "processing"
    assert sent == ["po-1"] and len(_audit(db, "payout.sent")) == 1
    # Only a requested payout can be checked or sent.
    assert client.post(f"{BASE}/payouts/po-1/check", headers=as_admin).status_code == 409
