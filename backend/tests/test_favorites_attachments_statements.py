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


def test_material_library_lists_uploads_and_reuse(client, db, as_teacher, as_student):
    _asset(db, "mat-a", "u-teacher", "lesson_material")
    _asset(db, "mat-b", "u-teacher", "lesson_material", ct="audio/mpeg")
    _asset(db, "mat-pending", "u-teacher", "lesson_material", status="pending")
    _asset(db, "mat-other", "u-student", "lesson_material")
    _asset(db, "clip-x", "u-teacher", "quiz_audio", ct="audio/mpeg")
    db.get(MediaAsset, "mat-a").name = "Tons Douala.pdf"
    db.commit()

    lib = client.get("/v1/me/teacher/materials", headers=as_teacher).json()
    # Only finished lesson files the teacher owns.
    assert {m["assetId"] for m in lib} == {"mat-a", "mat-b"}
    a = next(m for m in lib if m["assetId"] == "mat-a")
    assert a == {"assetId": "mat-a", "name": "Tons Douala.pdf", "icon": "picture-as-pdf",
                 "meta": "2 KB", "usedIn": 0}

    # Reusing a library file on a lesson counts it.
    client.post("/v1/me/teacher/lessons/lesson-later/materials",
                json={"assetId": "mat-a", "label": "Tons"}, headers=as_teacher)
    lib = client.get("/v1/me/teacher/materials", headers=as_teacher).json()
    assert next(m for m in lib if m["assetId"] == "mat-a")["usedIn"] == 1

    assert client.get("/v1/me/teacher/materials", headers=as_student).status_code == 403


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


def test_register_then_soft_delete_account(client, db, seed):
    res = client.post("/v1/auth/register", json={"email": "New@Example.com", "password": "long enough pw",
                                                  "name": "New Learner"})
    assert res.status_code == 201
    h = {"Authorization": f"Bearer {res.json()['access_token']}"}
    old_id = db.query(User).filter(User.email == "new@example.com").one().id

    assert client.delete("/v1/me", headers=h).status_code == 204
    # Every token is refused as signed-out, and the password no longer works.
    assert client.get("/v1/me/student", headers=h).status_code == 401
    assert client.post("/v1/auth/login", json={"email": "new@example.com",
                                                "password": "long enough pw"}).status_code == 401

    # The row stays for the record, but personal data is erased.
    db.expire_all()
    row = db.get(User, old_id)
    assert row.deleted_at is not None
    assert row.name == "Deleted account" and row.email == f"deleted-{old_id}@deleted.invalid"
    assert row.password_hash is None and row.phone is None

    # The address is free for a brand-new account.
    again = client.post("/v1/auth/register", json={"email": "new@example.com", "password": "long enough pw",
                                                    "name": "Back Again"})
    assert again.status_code == 201
    live = db.query(User).filter(User.email == "new@example.com", User.deleted_at.is_(None)).one()
    assert live.id != old_id and live.name == "Back Again"


def test_deletion_erases_linked_personal_data(client, db, seed, as_student):
    from app.models import DeviceToken, FavoriteTeacher, LearnerNote, Review

    uid = "u-student"
    client.put("/v1/me/favorites/" + db.query(Review.teacher_id).first()[0], headers=as_student)
    db.add(DeviceToken(user_id=uid, token="tok-1", platform="android"))
    db.add(LearnerNote(teacher_id=db.query(Review.teacher_id).first()[0], student_id=uid, body="shy"))
    db.add(Review(teacher_id=db.query(Review.teacher_id).first()[0], author_id=uid,
                  author_name="Franck", rating=5))
    db.commit()

    assert client.delete("/v1/me", headers=as_student).status_code == 204
    db.expire_all()
    assert db.query(FavoriteTeacher).filter_by(user_id=uid).count() == 0
    assert db.query(DeviceToken).filter_by(user_id=uid).count() == 0
    assert db.query(LearnerNote).filter_by(student_id=uid).count() == 0
    assert {r.author_name for r in db.query(Review).filter_by(author_id=uid)} == {"Deleted account"}


def _fake_google(monkeypatch, *, subject, email, verified):
    from app.services import oauth

    async def verify(token):
        return oauth.OAuthIdentity(provider="google", subject=subject, email=email,
                                   name="G User", email_verified=verified)

    monkeypatch.setattr(oauth, "verify_google", verify)


def test_google_first_sign_in_creates_then_signs_in(client, db, seed, monkeypatch):
    _fake_google(monkeypatch, subject="g-1", email="fresh@gmail.com", verified=True)
    first = client.post("/v1/auth/google", json={"idToken": "x"})
    assert first.status_code == 200
    second = client.post("/v1/auth/google", json={"idToken": "x"})
    assert second.status_code == 200
    assert db.query(User).filter(User.email == "fresh@gmail.com").count() == 1


def test_google_links_verified_email_and_refuses_unverified(client, db, seed, monkeypatch):
    # Verified: links to the existing password account.
    _fake_google(monkeypatch, subject="g-2", email="franck@example.com", verified=True)
    assert client.post("/v1/auth/google", json={"idToken": "x"}).status_code == 200
    assert db.get(User, "u-student").oauth_subject == "g-2"

    # Unverified address of a live account: a clear 409, not a crash.
    _fake_google(monkeypatch, subject="g-3", email="nosy@example.com", verified=False)
    assert client.post("/v1/auth/google", json={"idToken": "x"}).status_code == 409


def test_google_after_deletion_starts_a_new_account(client, db, seed, monkeypatch):
    _fake_google(monkeypatch, subject="g-4", email="again@gmail.com", verified=True)
    token = client.post("/v1/auth/google", json={"idToken": "x"}).json()["access_token"]
    assert client.delete("/v1/me", headers={"Authorization": f"Bearer {token}"}).status_code == 204
    assert client.post("/v1/auth/google", json={"idToken": "x"}).status_code == 200
    rows = db.query(User).filter(User.email == "again@gmail.com").all()
    assert len(rows) == 1 and rows[0].deleted_at is None
    closed = db.query(User).filter(User.deleted_at.is_not(None), User.oauth_subject == "g-4")
    assert closed.count() == 0


# --------------------------------------------------------------------------
# Teacher content: course videos and quiz clips
# --------------------------------------------------------------------------


def test_teacher_attaches_course_video_and_quiz_clip(client, db, as_teacher, as_student):
    from app.models import CourseLesson

    db.add(CourseLesson(id="cl-1", course_id="douala-foundations", position=1,
                        title_fr="Salutations", title_en="Greetings", minutes=12))
    db.commit()
    _asset(db, "vid-1", "u-teacher", "course_lesson", ct="video/mp4")
    _asset(db, "clip-2", "u-teacher", "quiz_audio", ct="audio/mp4")

    content = client.get("/v1/me/teacher/content", headers={**as_teacher, **EN}).json()
    assert content["courses"][0]["lessons"][0] == {"id": "cl-1", "position": 1, "title": "Greetings",
                                                   "minutes": 12, "assetId": None}
    assert content["quizzes"][0]["questions"][0]["id"] == "q1"

    res = client.put("/v1/me/teacher/content/course-lessons/cl-1/video", json={"assetId": "vid-1"},
                     headers=as_teacher)
    assert res.json()["courses"][0]["lessons"][0]["assetId"] == "vid-1"
    res = client.put("/v1/me/teacher/content/quizzes/douala-foundations/questions/q1/audio",
                     json={"assetId": "clip-2"}, headers=as_teacher)
    assert res.json()["quizzes"][0]["questions"][0]["audioAssetId"] == "clip-2"

    # Learners now get both.
    course = client.get("/v1/me/courses/douala-foundations", headers=as_student).json()
    assert course["lessons"][0]["assetId"] == "vid-1"
    quiz = client.get("/v1/quizzes/douala-foundations", headers=as_student).json()
    assert quiz["questions"][0]["audioAssetId"] == "clip-2"


def test_content_rules(client, db, as_teacher, as_student):
    from app.models import CourseLesson

    db.add(CourseLesson(id="cl-2", course_id="douala-foundations", position=2,
                        title_fr="x", title_en="x", minutes=5))
    db.commit()
    _asset(db, "vid-wrong-kind", "u-teacher", "quiz_audio", ct="audio/mp4")
    _asset(db, "vid-student", "u-student", "course_lesson", ct="video/mp4")
    url = "/v1/me/teacher/content/course-lessons/cl-2/video"
    assert client.put(url, json={"assetId": "vid-wrong-kind"}, headers=as_teacher).status_code == 404
    assert client.put(url, json={"assetId": "vid-student"}, headers=as_teacher).status_code == 404
    assert client.put(url, json={"assetId": "vid-student"}, headers=as_student).status_code == 403
    q = "/v1/me/teacher/content/quizzes/douala-foundations/questions/nope/audio"
    _asset(db, "clip-3", "u-teacher", "quiz_audio", ct="audio/mp4")
    assert client.put(q, json={"assetId": "clip-3"}, headers=as_teacher).status_code == 404
