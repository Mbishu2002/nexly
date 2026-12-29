"""Passwords, notifications, blocking, group sessions, profiles and receipts."""

from datetime import timedelta

import pytest

from app import worker
from app.api.v1.routes import auth as auth_routes
from app.models import (
    AvailabilitySlot,
    CourseLesson,
    Lesson,
    LessonParticipant,
    MediaAsset,
    ModerationFlag,
    Notification,
    Payment,
    SessionReview,
    Teacher,
    User,
)
from app.services import events, notify
from tests.conftest import NOW
from tests.test_infra import worker_db_fixture  # noqa: F401

EN = {"Accept-Language": "en"}
TOMORROW = (NOW + timedelta(days=1)).date()


def bearer(token):
    return {"Authorization": f"Bearer {token}", **EN}


def titles(client, headers):
    return [n["title"] for n in client.get("/v1/me/notifications", headers=headers).json()]


def book(client, headers):
    body = {"teacherId": "henriette-mbassi", "type": "single",
            "date": TOMORROW.isoformat(), "slot": "16:00"}
    return client.post("/v1/bookings", json=body, headers={**headers, **EN})


# --- passwords -------------------------------------------------------------


@pytest.fixture
def mailbox(monkeypatch):
    sent = []

    async def send_email(**mail):
        sent.append(mail)
        return notify.SendResult(ok=True)

    monkeypatch.setattr(notify, "send_email", send_email)
    return sent


@pytest.fixture
def account(client):
    body = {"name": "Awa", "email": "awa@example.com", "password": "first-password"}
    return client.post("/v1/auth/register", json=body).json()["access_token"]


def _expire_sessions(db):
    """Tokens carry whole seconds: pretend the change came a little later."""
    user = db.query(User).filter(User.email == "awa@example.com").one()
    user.password_changed_at += timedelta(seconds=2)
    db.commit()


def test_a_reset_link_works_once_and_signs_out_other_devices(client, db, account, mailbox):
    assert client.post("/v1/auth/forgot", json={"email": "awa@example.com"}).status_code == 204
    # Same answer for an address nobody has, and nothing is sent.
    assert client.post("/v1/auth/forgot", json={"email": "who@example.com"}).status_code == 204
    assert len(mailbox) == 1
    token = mailbox[0]["html"].split("/reset-password#")[1].split('"')[0]

    # The link is not a way to sign in.
    assert client.get("/v1/me/settings", headers=bearer(token)).status_code == 401
    body = {"token": token, "password": "second-password"}
    fresh = client.post("/v1/auth/reset", json=body)
    assert fresh.status_code == 200
    assert client.get("/v1/me/settings", headers=bearer(fresh.json()["access_token"])).status_code == 200
    assert client.post("/v1/auth/reset", json=body).status_code == 410
    login = {"email": "awa@example.com", "password": "second-password"}
    assert client.post("/v1/auth/login", json=login).status_code == 200

    _expire_sessions(db)
    assert client.get("/v1/me/settings", headers=bearer(account)).status_code == 401


def test_changing_a_password_needs_the_current_one(client, db, account):
    h = bearer(account)
    wrong = {"current": "nope", "password": "second-password"}
    assert client.post("/v1/auth/password", json=wrong, headers=h).status_code == 422
    right = {"current": "first-password", "password": "second-password"}
    assert client.post("/v1/auth/password", json=right, headers=h).status_code == 200
    _expire_sessions(db)
    assert client.get("/v1/me/settings", headers=h).status_code == 401


def test_google_link_drops_a_password_nobody_verified(client, db, account):
    from app.services.oauth import OAuthIdentity

    identity = OAuthIdentity(provider="google", subject="g-1", email="awa@example.com",
                             name="Awa", email_verified=True)
    user = auth_routes._upsert_oauth_user(db, identity, "fr")
    assert user.password_hash is None and user.password_changed_at is not None


# --- notifications ---------------------------------------------------------


def test_booking_tells_both_sides_in_their_own_language(client, db, seed, as_student, as_teacher):
    assert book(client, as_student).status_code == 201
    mine = client.get("/v1/me/notifications", headers={**as_student, **EN}).json()
    assert mine[0]["title"] == "Lesson confirmed" and mine[0]["unread"]
    assert "Tomorrow at 16:00" in mine[0]["body"] and mine[0]["target"]["kind"] == "lesson"
    fr = client.get("/v1/me/notifications", headers={**as_teacher, "Accept-Language": "fr"}).json()
    assert fr[0]["title"] == "Nouvelle réservation" and "demain à" in fr[0]["body"]

    assert client.get("/v1/me/student", headers=as_student).json()["unreadNotifications"] == 1
    assert client.post("/v1/me/notifications/read", headers=as_student).status_code == 204
    assert client.get("/v1/me/student", headers=as_student).json()["unreadNotifications"] == 0


def test_every_kind_renders_in_both_languages(db, seed):
    for kind in events.KINDS:
        events.emit(db, "u-student", kind, id="x", person="Awa", topic_fr="T", topic_en="T",
                    at=NOW.isoformat(), amount=1000, note="N", count=2)
    db.commit()
    for row in db.query(Notification):
        for locale in ("fr", "en"):
            shown = events.render(row, locale, "Africa/Douala")
            assert shown.title and shown.body and "{" not in shown.body


@pytest.mark.asyncio
async def test_worker_delivers_each_notification_once(
    client, db, seed, as_student, worker_db, mailbox
):
    book(client, as_student)
    assert await worker.deliver_notifications({}) == "2 of 2 delivered"
    assert len(mailbox) == 2
    assert await worker.deliver_notifications({}) == "0 of 0 delivered"
    assert len(mailbox) == 2


# --- blocking and safety -----------------------------------------------------


def test_block_from_a_conversation_and_undo_it(client, seed, as_student, as_teacher):
    url = "/v1/me/threads/thread-1"
    assert client.post(f"{url}/block", headers=as_student).status_code == 204
    thread = client.get(url, headers=as_student).json()
    assert thread["blocked"] and thread["blockedByMe"]
    theirs = client.get(url, headers=as_teacher).json()
    assert theirs["blocked"] and not theirs["blockedByMe"]
    assert client.post(f"{url}/messages", json={"text": "hi"}, headers=as_teacher).status_code == 403

    blocked = client.get("/v1/me/blocks", headers=as_student).json()
    assert [b["id"] for b in blocked] == [thread["personId"]] == ["u-teacher"]
    # The other side cannot lift it.
    client.delete("/v1/me/blocks/u-student", headers=as_teacher)
    assert client.get(url, headers=as_student).json()["blocked"]
    assert client.delete("/v1/me/blocks/u-teacher", headers=as_student).status_code == 204
    assert not client.get(url, headers=as_student).json()["blocked"]


def test_report_from_a_conversation(client, db, seed, as_student, as_outsider):
    from app.models import Report

    url = "/v1/me/threads/thread-1"
    assert client.get(f"{url}/report-context", headers=as_outsider).status_code == 404
    context = client.get(f"{url}/report-context", headers={**as_student, **EN}).json()
    assert context["target"]["role"] == "Teacher" and context["canBlock"]
    body = {"reason": "harassment", "details": "They keep writing after I asked them to stop."}
    assert client.post(f"{url}/reports", json=body, headers=as_student).status_code == 201
    row = db.query(Report).one()
    assert (row.thread_id, row.reported_user_id) == ("thread-1", "u-teacher")


def test_rest_messages_are_moderated_like_live_ones(client, db, seed, as_student, monkeypatch):
    from app.services import moderation

    verdict = moderation.Verdict(category="harassment", score=0.95, source="heuristic")
    monkeypatch.setattr(moderation, "classify_text", lambda text: verdict)
    url = "/v1/me/threads/thread-1/messages"
    res = client.post(url, json={"text": "something awful"}, headers=as_student)
    assert res.status_code == 422 and res.json()["detail"] == "Message withheld for review"
    assert db.query(ModerationFlag).count() == 1


# --- group sessions ----------------------------------------------------------


GROUP = {"topic": "Market talk", "description": "Haggling, politely.", "language": "douala",
         "day": TOMORROW.isoformat(), "time": "15:30", "duration": 60, "capacity": 3}


def test_teacher_runs_and_cancels_a_group(client, db, seed, as_student, as_teacher):
    h = {**as_teacher, **EN}
    made = client.post("/v1/me/teacher/groups", json=GROUP, headers=h)
    assert made.status_code == 201, made.text
    gid = made.json()["id"]
    # The 16:00 slot overlaps, so nobody can book it any more.
    assert book(client, as_student).status_code == 409
    assert client.post("/v1/me/teacher/groups", json=GROUP, headers=h).status_code == 409
    big = {**GROUP, "capacity": 40}
    assert client.post("/v1/me/teacher/groups", json=big, headers=h).status_code == 422

    before = db.get(User, "u-student").pass_credits
    assert client.post(f"/v1/group-sessions/{gid}/join", headers=as_student).status_code == 201
    detail = client.get(f"/v1/group-sessions/{gid}", headers={**as_student, **EN}).json()
    assert detail["joined"] and detail["people"] == ["Franck"] and not detail["mine"]
    assert detail["description"] == "Haggling, politely." and detail["language"] == "Douala"

    assert client.post(f"/v1/me/teacher/groups/{gid}/cancel", headers=as_student).status_code == 403
    assert client.post(f"/v1/me/teacher/groups/{gid}/cancel", headers=as_teacher).status_code == 204
    assert client.post(f"/v1/me/teacher/groups/{gid}/cancel", headers=as_teacher).status_code == 409
    db.expire_all()
    assert db.get(User, "u-student").pass_credits == before
    assert "Group session cancelled" in titles(client, {**as_student, **EN})


def test_everyone_in_a_group_can_review_it(client, db, seed, as_student, as_outsider):
    db.add(Lesson(id="g-done", teacher_id="henriette-mbassi", student_id="u-teacher", capacity=4,
                  topic_fr="T", topic_en="T", starts_at=NOW - timedelta(days=1), status="completed"))
    db.flush()
    for uid in ("u-student", "u-outsider"):
        db.add(LessonParticipant(lesson_id="g-done", user_id=uid, state="attended"))
    db.commit()
    body = {"sessionId": "g-done", "rating": 5, "showProfile": False}
    for h in (as_student, as_outsider):
        assert client.post("/v1/sessions/g-done/review", json=body, headers=h).status_code == 201
        assert client.post("/v1/sessions/g-done/review", json=body, headers=h).status_code == 409
    assert db.query(SessionReview).filter_by(lesson_id="g-done").count() == 2


# --- the teacher's page and calendar -------------------------------------------


def test_teacher_edits_and_hides_their_page(client, db, seed, as_teacher, as_student):
    h = {**as_teacher, **EN}
    url = "/v1/me/teacher/profile"
    patch = {"bio": "Twenty years of teaching.", "city": "Kribi",
             "languages": [{"slug": "douala", "level": "native"}, {"slug": "bassa", "level": "fluent"}]}
    body = client.patch(url, json=patch, headers=h).json()
    assert [x["name"] for x in body["languages"]] == ["Douala", "Bassa"] and body["listed"]
    public = client.get("/v1/teachers/henriette-mbassi", headers=EN).json()
    assert public["bio"] == "Twenty years of teaching." and public["city"] == "Kribi"
    assert client.patch(url, json={"headline": ""}, headers=h).status_code == 422

    assert client.patch(url, json={"hidden": True}, headers=h).json()["listed"] is False
    assert client.get("/v1/teachers/henriette-mbassi", headers=as_student).status_code == 404
    assert "henriette-mbassi" not in [t["id"] for t in client.get("/v1/teachers").json()]
    assert book(client, as_student).status_code == 404
    # Their own page stays visible to them.
    assert client.get("/v1/teachers/henriette-mbassi", headers=as_teacher).status_code == 200


def test_slots_repeat_weekly_and_can_be_removed(client, db, seed, as_teacher):
    day = NOW.date() + timedelta(days=9)
    body = {"day": day.isoformat(), "times": ["07:00"], "repeatWeeks": 2}
    slots = client.post("/v1/me/teacher/slots", json=body, headers=as_teacher).json()
    rows = db.query(AvailabilitySlot).filter(
        AvailabilitySlot.day.in_([day + timedelta(weeks=w) for w in range(4)])
    )
    assert rows.count() == 3
    week = client.get(f"/v1/me/teacher/week?start={day.isoformat()}", headers=as_teacher).json()
    assert [d["open"] for d in week if d["date"] == day.isoformat()] == [1]
    left = client.delete(f"/v1/me/teacher/slots/{slots[0]['id']}", headers=as_teacher)
    assert left.status_code == 200 and left.json() == []


def test_requests_are_listed_whatever_their_day(client, db, seed, as_student, as_teacher):
    db.get(Teacher, "henriette-mbassi").auto_accept = False
    db.commit()
    lesson_id = book(client, as_student).json()["id"]
    waiting = client.get("/v1/me/teacher/requests", headers=as_teacher).json()
    assert [w["id"] for w in waiting] == [lesson_id] and waiting[0]["studentId"] == "u-student"
    client.post(f"/v1/me/teacher/lessons/{lesson_id}/decline", headers=as_teacher)
    assert client.get("/v1/me/teacher/requests", headers=as_teacher).json() == []
    assert titles(client, {**as_student, **EN}) == ["Request declined"]


def test_a_course_needs_a_video_to_be_published(client, db, seed, as_teacher):
    url = "/v1/me/teacher/content/courses"
    body = {"title": "Bassa basics", "language": "bassa"}
    courses = client.post(url, json=body, headers=as_teacher).json()["courses"]
    course = next(c for c in courses if c["title"] == "Bassa basics")
    assert course["language"] == "bassa"
    client.post(f"{url}/{course['id']}/lessons", json={"title": "Hello"}, headers=as_teacher)
    publish = {"published": True}
    assert client.patch(f"{url}/{course['id']}", json=publish, headers=as_teacher).status_code == 409
    db.add(MediaAsset(id="cv", owner_id="u-teacher", kind="course_lesson", storage_key="cv.mp4",
                      status="ready"))
    db.flush()
    db.query(CourseLesson).filter_by(course_id=course["id"]).update({"media_asset_id": "cv"})
    db.commit()
    assert client.patch(f"{url}/{course['id']}", json=publish, headers=as_teacher).status_code == 200


def test_teacher_statements_list_each_month(client, seed, as_teacher):
    months = client.get("/v1/me/teacher/statements", headers={**as_teacher, **EN}).json()
    assert months and months[0]["total"] > 0 and months[0]["label"].split(" ")[1].isdigit()
    moves = client.get("/v1/me/teacher/movements", headers={**as_teacher, **EN}).json()
    assert moves[0]["title"] == "Franck Bishu"


# --- photo, payments -----------------------------------------------------------


def test_a_teacher_photo_shows_everywhere(client, db, seed, as_teacher, as_student):
    db.add(MediaAsset(id="pic", owner_id="u-teacher", kind="avatar", storage_key="avatar/x.jpg",
                      status="uploaded"))
    db.commit()
    assert client.put("/v1/me/avatar", json={"assetId": "pic"}, headers=as_student).status_code == 404
    assert client.put("/v1/me/avatar", json={"assetId": "pic"}, headers=as_teacher).status_code == 200
    db.expire_all()
    assert db.get(Teacher, "henriette-mbassi").avatar_url == "r2:avatar/x.jpg"
    # No storage in tests: the reference must not leak out as a broken image.
    assert client.get("/v1/teachers/henriette-mbassi").json()["avatar"] is None
    client.delete("/v1/me/avatar", headers=as_teacher)
    db.expire_all()
    assert db.get(User, "u-teacher").avatar_url is None


def test_payment_history_and_receipt(client, db, seed, as_student, as_outsider):
    db.add_all([
        Payment(id="p-ok", user_id="u-student", provider_ref="tx-1", amount_xaf=30000, credits=5,
                status="successful"),
        Payment(id="p-open", user_id="u-student", provider_ref="tx-2", amount_xaf=2000, credits=1),
        Payment(id="p-never", user_id="u-student", provider_ref="pending-abc", amount_xaf=2000),
    ])
    db.commit()
    rows = client.get("/v1/web/payments", headers=as_student).json()
    assert {r["id"]: r["status"] for r in rows} == {"p-ok": "successful", "p-open": "pending"}
    assert client.post("/v1/web/payments/p-ok/receipt", headers=as_outsider).status_code == 404
    assert client.post("/v1/web/payments/p-open/receipt", headers=as_student).status_code == 404
    link = client.post("/v1/web/payments/p-ok/receipt", headers=as_student).json()["url"]
    pdf = client.get(link)
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
    assert client.get(link[:-3] + "xxx").status_code == 404
