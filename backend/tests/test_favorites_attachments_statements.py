"""Favourites, chat attachments, lesson materials, quiz audio, earnings
statements, teacher auto-accept, and account deletion."""

from datetime import UTC, datetime, timedelta

import pytest

from app.models import AvailabilitySlot, LedgerEntry, Lesson, MediaAsset, Quiz, User

EN = {"Accept-Language": "en"}
NOW = datetime.now(UTC)


@pytest.fixture(autouse=True)
def _signed_urls(monkeypatch):
    monkeypatch.setattr("app.services.storage.presign_playback", lambda key: "https://signed")


def _asset(db, asset_id, owner, kind, status="uploaded", ct="application/pdf", size=2048):
    db.add(MediaAsset(id=asset_id, owner_id=owner, kind=kind, storage_key=f"{kind}/{owner}/{asset_id}",
                      content_type=ct, size_bytes=size, status=status))
    db.commit()


# --------------------------------------------------------------------------
# Favourites
# --------------------------------------------------------------------------


def test_favourites_round_trip_and_saved_filter(client, as_student, as_outsider):
    url = "/v1/me/favorites/henriette-mbassi"
    assert client.get("/v1/me/favorites", headers=as_student).json() == []
    assert client.put(url, headers=as_student).status_code == 204
    assert client.put(url, headers=as_student).status_code == 204  # idempotent
    assert client.get("/v1/me/favorites", headers=as_student).json() == ["henriette-mbassi"]

    saved = client.get("/v1/teachers?filter=saved", headers=as_student).json()
    assert [t["id"] for t in saved] == ["henriette-mbassi"]
    # Someone else's favourites, or none at all when signed out.
    assert client.get("/v1/teachers?filter=saved", headers=as_outsider).json() == []
    assert client.get("/v1/teachers?filter=saved").json() == []

    assert client.delete(url, headers=as_student).status_code == 204
    assert client.get("/v1/me/favorites", headers=as_student).json() == []


def test_cannot_favourite_hidden_teacher(client, as_student):
    assert client.put("/v1/me/favorites/hidden-teacher", headers=as_student).status_code == 404


# --------------------------------------------------------------------------
# Chat attachments
# --------------------------------------------------------------------------


def test_attachment_is_sent_and_visible_to_the_other_side_only(client, db, as_student, as_teacher, as_outsider):
    _asset(db, "att-1", "u-student", "message_attachment", ct="image/png")
    res = client.post(
        "/v1/me/threads/thread-1/messages",
        json={"text": "", "attachmentAssetId": "att-1", "attachmentName": "tones.png"},
        headers=as_student,
    )
    assert res.status_code == 201
    last = res.json()["messages"][-1]
    assert last["attachment"] == {"assetId": "att-1", "name": "tones.png", "contentType": "image/png"}
    assert res.json()["preview"] == "📎 tones.png"

    assert client.get("/v1/media/att-1", headers=as_teacher).status_code == 200
    assert client.get("/v1/media/att-1", headers=as_outsider).status_code == 403


def test_attachment_rules(client, db, as_student):
    _asset(db, "att-theirs", "u-teacher", "message_attachment")
    _asset(db, "att-pending", "u-student", "message_attachment", status="pending")
    _asset(db, "att-wrong-kind", "u-student", "lesson_intro")
    url = "/v1/me/threads/thread-1/messages"
    for asset_id, code in [("att-theirs", 404), ("att-wrong-kind", 404), ("att-pending", 409)]:
        assert client.post(url, json={"attachmentAssetId": asset_id}, headers=as_student).status_code == code
    # Neither text nor file.
    assert client.post(url, json={"text": "  "}, headers=as_student).status_code == 422


# --------------------------------------------------------------------------
# Lesson materials
# --------------------------------------------------------------------------


def test_teacher_attaches_material_learner_opens_it(client, db, as_student, as_teacher, as_outsider):
    _asset(db, "mat-1", "u-teacher", "lesson_material", size=3 * 1024 * 1024)
    res = client.post(
        "/v1/me/teacher/lessons/lesson-later/materials",
        json={"assetId": "mat-1", "label": "Fiche des tons"},
        headers=as_teacher,
    )
    assert res.status_code == 201

    detail = client.get("/v1/me/lessons/lesson-later", headers={**as_student, **EN}).json()
    mat = next(m for m in detail["materials"] if m.get("assetId") == "mat-1")
    assert mat["label"] == "Fiche des tons" and mat["icon"] == "picture-as-pdf" and mat["meta"] == "3.0 MB"

    assert client.get("/v1/media/mat-1", headers=as_student).status_code == 200
    assert client.get("/v1/media/mat-1", headers=as_outsider).status_code == 403


def test_material_rules(client, db, as_teacher, as_student):
    _asset(db, "mat-student", "u-student", "lesson_material")
    url = "/v1/me/teacher/lessons/lesson-later/materials"
    assert client.post(url, json={"assetId": "mat-student", "label": "x"}, headers=as_teacher).status_code == 404
    assert client.post("/v1/me/teacher/lessons/nope/materials", json={"assetId": "mat-student", "label": "x"},
                       headers=as_teacher).status_code == 404
    assert client.post(url, json={"assetId": "mat-student", "label": "x"}, headers=as_student).status_code == 403


# --------------------------------------------------------------------------
# Quiz audio
# --------------------------------------------------------------------------


def test_quiz_question_exposes_audio_any_learner_may_play(client, db, as_student, as_outsider):
    _asset(db, "clip-1", "u-teacher", "quiz_audio", ct="audio/mpeg")
    quiz = db.get(Quiz, "douala-foundations")
    questions = [dict(q) for q in quiz.questions]
    questions[0]["audio_asset_id"] = "clip-1"
    quiz.questions = questions
    db.commit()

    q = client.get("/v1/quizzes/douala-foundations", headers=as_student).json()["questions"]
    assert q[0]["audioAssetId"] == "clip-1"
    assert client.get("/v1/media/clip-1", headers=as_outsider).status_code == 200


# --------------------------------------------------------------------------
# Earnings statement
# --------------------------------------------------------------------------


def test_statement_link_serves_a_pdf_and_is_not_a_login_token(client, as_teacher, as_student):
    res = client.post("/v1/me/teacher/statement", headers=as_teacher)
    assert res.status_code == 200
    url = res.json()["url"]
    token = url.rsplit("/", 1)[-1]

    pdf = client.get(url.replace("http://testserver", ""))
    assert pdf.status_code == 200
    assert pdf.headers["content-type"] == "application/pdf"
    assert pdf.content.startswith(b"%PDF-1.4") and pdf.content.rstrip().endswith(b"%%EOF")
    assert b"Henriette" in pdf.content

    # The link token must not authenticate API calls...
    assert client.get("/v1/me/student", headers={"Authorization": f"Bearer {token}"}).status_code == 401
    # ...and a login token must not open a statement.
    login = as_teacher["Authorization"].split()[1]
    assert client.get(f"/v1/statements/{login}").status_code == 404

    assert client.post("/v1/me/teacher/statement", headers=as_student).status_code == 403
    assert client.post("/v1/me/teacher/statement?month=2026-13", headers=as_teacher).status_code == 400


# --------------------------------------------------------------------------
# Auto-accept
# --------------------------------------------------------------------------


def _book(client, as_student):
    day = (NOW + timedelta(days=1)).date().isoformat()
    res = client.post("/v1/bookings", json={"teacherId": "henriette-mbassi", "type": "single",
                                             "date": day, "slot": "16:00"}, headers={**as_student, **EN})
    assert res.status_code == 201
    return res.json()["id"], day


def test_auto_accept_on_confirms_immediately(client, db, as_student, as_teacher):
    assert client.get("/v1/me/teacher", headers=as_teacher).json()["autoAccept"] is True
    lesson_id, _ = _book(client, as_student)
    assert db.get(Lesson, lesson_id).status == "confirmed"


def test_manual_accept_and_decline(client, db, as_student, as_teacher):
    res = client.patch("/v1/me/teacher/settings", json={"autoAccept": False}, headers=as_teacher)
    assert res.json() == {"autoAccept": False}

    lesson_id, day = _book(client, as_student)
    db.expire_all()
    assert db.get(Lesson, lesson_id).status == "pending"
    slots = client.get(f"/v1/me/teacher/slots?day={day}", headers={**as_teacher, **EN}).json()
    pending = next(s for s in slots if s["lessonId"] == lesson_id)
    assert pending["state"] == "pending" and pending["statusLabel"] == "To confirm"

    # Decline: credit back, slot free again, ledger reversed.
    assert client.post(f"/v1/me/teacher/lessons/{lesson_id}/decline", headers=as_teacher).status_code == 200
    db.expire_all()
    assert db.get(Lesson, lesson_id).status == "cancelled"
    assert db.get(User, "u-student").pass_credits == 3
    assert db.get(AvailabilitySlot, "slot-free-1").state == "free"
    assert {e.state for e in db.query(LedgerEntry).filter(LedgerEntry.lesson_id == lesson_id)} == {"reversed"}
    # Answering twice is a conflict.
    assert client.post(f"/v1/me/teacher/lessons/{lesson_id}/accept", headers=as_teacher).status_code == 409

    lesson_id, _ = _book(client, as_student)
    assert client.post(f"/v1/me/teacher/lessons/{lesson_id}/accept", headers=as_teacher).status_code == 200
    db.expire_all()
    assert db.get(Lesson, lesson_id).status == "confirmed"


# --------------------------------------------------------------------------
# Sign-up and account deletion
# --------------------------------------------------------------------------


def test_register_then_delete_account(client, db, seed):
    res = client.post("/v1/auth/register", json={"email": "New@Example.com", "password": "long enough pw",
                                                  "name": "New Learner"})
    assert res.status_code == 201
    h = {"Authorization": f"Bearer {res.json()['access_token']}"}
    assert client.put("/v1/me/favorites/henriette-mbassi", headers=h).status_code == 204

    assert client.delete("/v1/me", headers=h).status_code == 204
    # The token stops working, the email is free again, and nothing personal remains.
    assert client.get("/v1/me/student", headers=h).status_code == 403
    assert client.post("/v1/auth/login", json={"email": "new@example.com",
                                                "password": "long enough pw"}).status_code == 401
    row = db.query(User).filter(User.name == "Compte supprimé").one()
    assert row.email.endswith("@deleted.invalid") and row.password_hash is None
    again = client.post("/v1/auth/register", json={"email": "new@example.com", "password": "long enough pw",
                                                    "name": "Back Again"})
    assert again.status_code == 201
