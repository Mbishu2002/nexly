"""Course detail and enrolment, account settings, a teacher's view of one
learner, and the application intro-video link."""

import asyncio

from app.models import CourseLesson, CourseProgress, MediaAsset, User
from app.services import notify

FR = {"Accept-Language": "fr"}
EN = {"Accept-Language": "en"}


# --------------------------------------------------------------------------
# Courses
# --------------------------------------------------------------------------


def _add_lessons(db, n=3, asset_id=None):
    for i in range(n):
        db.add(
            CourseLesson(
                course_id="douala-foundations",
                position=i + 1,
                title_fr=f"Leçon {i + 1}",
                title_en=f"Lesson {i + 1}",
                minutes=15,
                media_asset_id=asset_id if i == 0 else None,
            )
        )
    db.commit()


def test_course_list_shows_teacher_name_not_id(client, as_student):
    courses = client.get("/v1/me/courses", headers={**as_student, **EN}).json()
    assert courses[0]["teacher"] == "Dr. Henriette Mbassi"


def test_course_detail_is_localised_and_marks_done(client, db, as_student):
    _add_lessons(db)
    res = client.get("/v1/me/courses/douala-foundations", headers={**as_student, **EN})
    assert res.status_code == 200
    body = res.json()
    assert body["title"] == "Douala foundations"
    assert body["enrolled"] is True
    assert [x["title"] for x in body["lessons"]] == ["Lesson 1", "Lesson 2", "Lesson 3"]
    # Seeded progress is 11 of 24, so all three seeded lessons are done.
    assert all(x["done"] for x in body["lessons"])
    assert body["quizId"] == "douala-foundations"


def test_unknown_course_is_404(client, as_student):
    assert client.get("/v1/me/courses/nope", headers=as_student).status_code == 404


def test_enrol_is_idempotent_and_progress_only_moves_forward(client, db, as_outsider):
    url = "/v1/me/courses/douala-foundations"
    assert client.post(f"{url}/progress", json={"completed": 1}, headers=as_outsider).status_code == 409

    first = client.post(f"{url}/enroll", headers=as_outsider).json()
    assert first["enrolled"] is True and first["completed"] == 0
    client.post(f"{url}/enroll", headers=as_outsider)
    assert db.query(CourseProgress).filter_by(user_id="u-outsider").count() == 1

    assert client.post(f"{url}/progress", json={"completed": 5}, headers=as_outsider).json()["completed"] == 5
    # Rewatching an earlier lesson must not reset progress.
    assert client.post(f"{url}/progress", json={"completed": 2}, headers=as_outsider).json()["completed"] == 5
    # Clamped to the course length.
    assert client.post(f"{url}/progress", json={"completed": 999}, headers=as_outsider).json()["completed"] == 24


def test_enrolled_learner_can_play_course_media(client, db, seed, as_student, as_outsider, monkeypatch):
    asset = MediaAsset(
        id="asset-1", owner_id="u-teacher", kind="course_lesson",
        storage_key="course_lesson/u-teacher/x.mp4", status="ready",
    )
    db.add(asset)
    db.commit()
    _add_lessons(db, n=1, asset_id="asset-1")
    monkeypatch.setattr("app.services.storage.presign_playback", lambda key: "https://signed")

    # The seeded student is enrolled; the outsider is not.
    assert client.get("/v1/media/asset-1", headers=as_student).status_code == 200
    assert client.get("/v1/media/asset-1", headers=as_outsider).status_code == 403

    client.post("/v1/me/courses/douala-foundations/enroll", headers=as_outsider)
    assert client.get("/v1/media/asset-1", headers=as_outsider).status_code == 200


# --------------------------------------------------------------------------
# Settings
# --------------------------------------------------------------------------


def test_settings_read_and_partial_update(client, db, as_student):
    body = client.get("/v1/me/settings", headers=as_student).json()
    assert body["email"] == "franck@example.com"
    assert body["notifications"] == {"messages": True, "reminders": True, "marketing": False}

    res = client.patch(
        "/v1/me/settings",
        json={"timezone": "Europe/Paris", "notifications": {"messages": False, "reminders": True, "marketing": False}},
        headers=as_student,
    )
    assert res.status_code == 200
    assert res.json()["timezone"] == "Europe/Paris"
    assert res.json()["name"] == "Franck Bishu"  # untouched

    user = db.get(User, "u-student")
    db.refresh(user)
    assert user.notification_prefs["messages"] is False


def test_settings_reject_an_unknown_timezone(client, as_student):
    res = client.patch("/v1/me/settings", json={"timezone": "Mars/Olympus"}, headers=as_student)
    assert res.status_code == 400


def test_settings_reject_an_unsupported_locale(client, as_student):
    res = client.patch("/v1/me/settings", json={"locale": "de"}, headers=as_student)
    assert res.status_code == 422


def test_muted_category_skips_push(db, seed):
    user = db.get(User, "u-student")
    user.notification_prefs = {"messages": False}
    db.commit()
    result = asyncio.run(
        notify.send_push(db, user_id="u-student", title="x", body="y", category="messages")
    )
    assert result.skipped and "muted" in result.detail


# --------------------------------------------------------------------------
# Teacher: one learner
# --------------------------------------------------------------------------


def test_teacher_sees_learner_detail(client, as_teacher):
    res = client.get("/v1/me/teacher/learners/u-student", headers={**as_teacher, **EN})
    assert res.status_code == 200
    body = res.json()
    assert body["learner"]["name"] == "Franck Bishu"
    assert body["level"] == "A2"
    assert body["threadId"] == "thread-1"
    assert len(body["lessons"]) == 3


def test_teacher_cannot_read_a_learner_they_never_taught(client, as_teacher):
    assert client.get("/v1/me/teacher/learners/u-outsider", headers=as_teacher).status_code == 404


def test_teacher_saves_and_clears_a_note(client, as_teacher):
    url = "/v1/me/teacher/learners/u-student/note"
    saved = client.put(url, json={"body": "Works on tones", "kind": "goal"}, headers=as_teacher).json()
    assert saved["learner"]["note"] == "Works on tones"
    assert saved["learner"]["noteKind"] == "goal"

    roster = client.get("/v1/me/teacher/learners", headers=as_teacher).json()
    assert roster[0]["note"] == "Works on tones"

    cleared = client.put(url, json={"body": "  "}, headers=as_teacher).json()
    assert cleared["learner"]["note"] is None


def test_learners_cannot_use_the_note_route(client, as_student):
    res = client.put("/v1/me/teacher/learners/u-student/note", json={"body": "x"}, headers=as_student)
    assert res.status_code == 403


# --------------------------------------------------------------------------
# Application intro video
# --------------------------------------------------------------------------


def test_attach_intro_video(client, db, as_outsider):
    db.add_all(
        [
            MediaAsset(id="vid-mine", owner_id="u-outsider", kind="lesson_intro",
                       storage_key="lesson_intro/u-outsider/a.mp4", size_bytes=4_200_000,
                       status="uploaded"),
            MediaAsset(id="vid-theirs", owner_id="u-student", kind="lesson_intro",
                       storage_key="lesson_intro/u-student/b.mp4", status="uploaded"),
            MediaAsset(id="vid-pending", owner_id="u-outsider", kind="lesson_intro",
                       storage_key="lesson_intro/u-outsider/c.mp4", status="pending"),
        ]
    )
    db.commit()
    url = "/v1/me/application/video"

    assert client.post(url, json={"assetId": "vid-theirs"}, headers=as_outsider).status_code == 404
    assert client.post(url, json={"assetId": "vid-pending"}, headers=as_outsider).status_code == 409

    res = client.post(url, json={"assetId": "vid-mine"}, headers={**as_outsider, **EN})
    assert res.status_code == 200
    video = res.json()["video"]
    assert video["assetId"] == "vid-mine"
    assert video["size"] == "4.2 MB"


# --------------------------------------------------------------------------
# Threads from the teacher's side
# --------------------------------------------------------------------------


def test_teacher_can_read_and_reply_to_a_thread(client, as_teacher):
    threads = client.get("/v1/me/threads", headers=as_teacher).json()
    assert [t["id"] for t in threads] == ["thread-1"]
    # The teacher sees the learner's name, not their own.
    assert threads[0]["name"] == "Franck Bishu"

    res = client.post("/v1/me/threads/thread-1/messages", json={"text": "À demain"}, headers=as_teacher)
    assert res.status_code == 201
    assert res.json()["messages"][-1] == {"from": "me", "text": "À demain", "time": res.json()["messages"][-1]["time"], "attachment": None}


def test_outsider_still_cannot_read_a_thread(client, as_outsider):
    assert client.get("/v1/me/threads/thread-1", headers=as_outsider).status_code == 404
    assert client.get("/v1/me/threads", headers=as_outsider).json() == []


# --------------------------------------------------------------------------
# Onboarding choices
# --------------------------------------------------------------------------


def test_onboarding_saves_language_goals_and_level(client, db, as_student):
    from app import catalog

    slug = catalog.LANGUAGES[0]["slug"]
    goal = catalog.MOTIVATIONS[0][0]
    level = catalog.LEVELS[0][0]
    res = client.post(
        "/v1/me/onboarding",
        json={"language": slug, "goals": [goal], "level": level},
        headers=as_student,
    )
    assert res.status_code == 204

    student = client.get("/v1/me/student", headers={**as_student, **EN}).json()
    assert student["level"] == level
    assert len(student["languages"]) == 1

    # Running it again with the same language does not duplicate it.
    client.post("/v1/me/onboarding", json={"language": slug, "goals": [], "level": level}, headers=as_student)
    assert len(client.get("/v1/me/student", headers=as_student).json()["languages"]) == 1


def test_onboarding_rejects_unknown_values(client, as_student):
    bad = {"language": "klingon", "goals": [], "level": "A1"}
    assert client.post("/v1/me/onboarding", json=bad, headers=as_student).status_code == 400


# --------------------------------------------------------------------------
# Classroom notes and group access
# --------------------------------------------------------------------------


def test_participant_adds_a_classroom_note(client, seed, as_student, as_outsider):
    lesson_id = seed["lesson_soon"].id
    res = client.post(f"/v1/sessions/{lesson_id}/notes", json={"text": "Mbolo = bonjour"}, headers=as_student)
    assert res.status_code == 201
    assert res.json()["notes"][-1]["text"] == "Mbolo = bonjour"
    assert res.json()["notes"][-1]["from"] == "me"

    assert client.post(f"/v1/sessions/{lesson_id}/notes", json={"text": "x"}, headers=as_outsider).status_code == 403


def test_group_participant_can_open_the_classroom(client, db, seed, as_student, as_outsider):
    from datetime import UTC, datetime, timedelta

    from app.models import Lesson

    db.add(Lesson(
        id="group-x", teacher_id="henriette-mbassi", student_id="u-teacher",
        topic_fr="Atelier", topic_en="Workshop",
        starts_at=datetime.now(UTC) + timedelta(days=1), duration_minutes=60,
        status="confirmed", capacity=3,
    ))
    db.commit()

    assert client.get("/v1/sessions/group-x/classroom", headers=as_student).status_code == 403
    assert client.post("/v1/group-sessions/group-x/join", headers=as_student).status_code == 201
    assert client.get("/v1/sessions/group-x/classroom", headers=as_student).status_code == 200
    assert client.get("/v1/sessions/group-x/classroom", headers=as_outsider).status_code == 403

    # The group lesson must not put the teacher on their own roster.
    roster = client.get("/v1/me/teacher/learners", headers={"Authorization": as_student["Authorization"]})
    assert roster.status_code == 403  # learners cannot see rosters at all


# --------------------------------------------------------------------------
# Teacher availability
# --------------------------------------------------------------------------


def test_teacher_opens_blocks_and_unblocks_slots(client, as_teacher):
    from datetime import date, timedelta

    # Unusual times so they cannot collide with seeded availability.
    day = (date.today() + timedelta(days=3)).isoformat()
    res = client.post(
        "/v1/me/teacher/slots",
        json={"day": day, "times": ["06:10", "06:40", "06:10"]},
        headers={**as_teacher, **EN},
    )
    assert res.status_code == 201
    mine = [s for s in res.json() if s["start"] in ("06:10", "06:40")]
    assert [(s["start"], s["state"]) for s in mine] == [("06:10", "open"), ("06:40", "open")]

    # Re-sending is harmless.
    again = client.post("/v1/me/teacher/slots", json={"day": day, "times": ["06:10"]}, headers=as_teacher)
    assert len(again.json()) == len(res.json())

    def offered():
        avail = client.get("/v1/teachers/henriette-mbassi/availability", headers=EN).json()
        return [s for d in avail for s in d["slots"]]

    assert "06:10" in offered()
    blocked = client.post(f"/v1/me/teacher/slots/{mine[0]['id']}/block", headers={**as_teacher, **EN}).json()
    assert next(s for s in blocked if s["id"] == mine[0]["id"])["state"] == "blocked"
    # A blocked slot is not offered to learners.
    assert "06:10" not in offered()

    unblocked = client.post(f"/v1/me/teacher/slots/{mine[0]['id']}/unblock", headers=as_teacher).json()
    assert next(s for s in unblocked if s["id"] == mine[0]["id"])["state"] == "open"
    assert "06:10" in offered()


def test_slots_reject_past_and_foreign(client, as_teacher, as_student):
    from datetime import date, timedelta

    past = (date.today() - timedelta(days=1)).isoformat()
    assert client.post("/v1/me/teacher/slots", json={"day": past, "times": ["09:00"]}, headers=as_teacher).status_code == 400
    assert client.post("/v1/me/teacher/slots", json={"day": "nope", "times": ["09:00"]}, headers=as_teacher).status_code == 400
    assert client.post("/v1/me/teacher/slots/missing/block", headers=as_teacher).status_code == 404
    assert client.post("/v1/me/teacher/slots", json={"day": past, "times": ["09:00"]}, headers=as_student).status_code == 403


def test_push_payload_carries_apns_alert(db, seed, monkeypatch):
    """iOS only shows an FCM push with an aps block and APNs alert headers."""
    from app.core.config import settings
    from app.models import DeviceToken

    db.add(DeviceToken(user_id="u-student", token="ios-fcm-token", platform="ios"))
    db.commit()

    sent: list[dict] = []

    class FakeRes:
        status_code = 200
        text = "{}"

    class FakeClient:
        def __init__(self, *a, **k): ...
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def post(self, url, json, headers):
            sent.append(json)
            return FakeRes()

    async def fake_token():
        return "access"

    monkeypatch.setattr(notify, "_access_token", fake_token)
    monkeypatch.setattr(notify.httpx, "AsyncClient", FakeClient)
    monkeypatch.setattr(settings, "fcm_project_id", "nexly-test")

    result = asyncio.run(notify.send_push(db, user_id="u-student", title="Hi", body="There"))
    assert result.ok
    msg = next(m["message"] for m in sent if m["message"]["token"] == "ios-fcm-token")
    assert msg["apns"]["payload"]["aps"]["sound"] == "default"
    assert msg["apns"]["headers"]["apns-push-type"] == "alert"
    assert msg["android"]["priority"] == "high"
