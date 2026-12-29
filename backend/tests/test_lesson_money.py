"""Credits, slots and earnings must move together, once, and only for a real lesson."""

from datetime import UTC, datetime, time, timedelta

import pytest

from app import worker
from app.models import (
    AvailabilitySlot,
    Block,
    LedgerEntry,
    Lesson,
    LessonParticipant,
    Payment,
    User,
)
from tests.conftest import NOW, auth
from tests.test_infra import worker_db_fixture  # noqa: F401

EN = {"Accept-Language": "en"}
TOMORROW = (NOW + timedelta(days=1)).date()


def credits(db, uid="u-student"):
    db.expire_all()
    return db.get(User, uid).pass_credits


def book(client, headers, **over):
    body = {"teacherId": "henriette-mbassi", "type": "single",
            "date": TOMORROW.isoformat(), "slot": "16:00", **over}
    return client.post("/v1/bookings", json=body, headers={**headers, **EN})


def states(db, lesson_id):
    db.expire_all()
    return [e.state for e in db.query(LedgerEntry).filter(LedgerEntry.lesson_id == lesson_id)]


@pytest.fixture
def group(db, seed):
    lesson = Lesson(
        id="group-1", teacher_id="henriette-mbassi", student_id="u-teacher",
        topic_fr="Conversation", topic_en="Conversation", capacity=2,
        starts_at=NOW + timedelta(days=1), duration_minutes=60, status="confirmed",
    )
    db.add(lesson)
    db.commit()
    return lesson


# --- time zones -----------------------------------------------------------


@pytest.mark.parametrize("zone", ["Africa/Douala", "America/Montreal", "Europe/Paris", "Asia/Tokyo"])
def test_a_learner_abroad_books_the_instant_the_teacher_offered(
    client, db, seed, as_student, as_teacher, zone
):
    seed["student"].timezone = zone
    db.commit()
    days = client.get("/v1/teachers/henriette-mbassi/availability",
                      headers={**as_student, **EN}).json()
    first = days[0]
    assert first["tz"] == zone
    res = book(client, as_student, date=first["date"], slot=first["slots"][0], tz=first["tz"])
    assert res.status_code == 201

    lesson = db.get(Lesson, res.json()["id"])
    # 16:00 in Douala (UTC+1), whatever the learner's clock says.
    assert lesson.starts_at == datetime.combine(TOMORROW, time(15), tzinfo=UTC)
    slots = client.get(f"/v1/me/teacher/slots?day={TOMORROW}", headers={**as_teacher, **EN}).json()
    assert next(s for s in slots if s["lessonId"] == lesson.id)["start"] == "16:00"


def test_visitors_see_the_teachers_clock_and_no_past_slots(client, db, seed):
    yesterday = (NOW - timedelta(days=1)).date()
    db.add(AvailabilitySlot(teacher_id="henriette-mbassi", day=yesterday,
                            start_time=time(9), state="free"))
    db.commit()
    days = client.get("/v1/teachers/henriette-mbassi/availability", headers=EN).json()
    assert [(d["date"], d["slots"], d["tz"]) for d in days] == [
        (TOMORROW.isoformat(), ["16:00", "17:00"], "Africa/Douala")
    ]


# --- who may book, and with what ------------------------------------------


def test_a_teacher_cannot_book_or_join_their_own_lessons(client, db, seed, group, as_teacher):
    seed["teacher_user"].pass_credits = 5
    db.commit()
    assert book(client, as_teacher).status_code == 403
    assert client.post("/v1/group-sessions/group-1/join", headers=as_teacher).status_code == 403
    assert credits(db, "u-teacher") == 5


@pytest.mark.parametrize("pair", [("u-teacher", "u-student"), ("u-student", "u-teacher")])
def test_blocked_people_cannot_book_or_join(client, db, seed, group, as_student, pair):
    db.add(Block(blocker_id=pair[0], blocked_id=pair[1]))
    db.commit()
    assert book(client, as_student).status_code == 403
    assert client.post("/v1/group-sessions/group-1/join", headers=as_student).status_code == 403
    assert credits(db) == 3


def test_group_is_not_a_bookable_type(client, seed, as_student):
    assert book(client, as_student, type="group").status_code == 400


def test_losing_the_slot_does_not_cost_the_credit(client, db, seed, as_student):
    assert book(client, as_student).status_code == 201
    assert book(client, as_student).status_code == 409
    assert credits(db) == 2


def test_the_last_credit_is_spent_once(client, db, seed, group, as_student):
    seed["student"].pass_credits = 1
    db.commit()
    assert book(client, as_student).status_code == 201
    assert book(client, as_student, slot="17:00").status_code == 402
    assert client.post("/v1/group-sessions/group-1/join", headers=as_student).status_code == 402
    assert credits(db) == 0
    assert db.get(AvailabilitySlot, "slot-free-2").state == "free"


# --- cancelling and moving ------------------------------------------------


def test_cancelling_early_undoes_everything_once(client, db, seed, as_student):
    lid = book(client, as_student).json()["id"]
    res = client.post(f"/v1/me/lessons/{lid}/cancel", headers=as_student)
    assert res.json() == {"refunded": True}
    assert credits(db) == 3
    assert states(db, lid) == ["reversed"]
    assert db.get(AvailabilitySlot, "slot-free-1").state == "free"
    assert client.post(f"/v1/me/lessons/{lid}/cancel", headers=as_student).status_code == 409
    assert credits(db) == 3


def test_cancelling_late_uses_the_credit(client, db, seed, as_student):
    lesson = seed["lesson_later"]
    lesson.starts_at = datetime.now(UTC) + timedelta(hours=2)
    db.commit()
    res = client.post("/v1/me/lessons/lesson-later/cancel", headers=as_student)
    assert res.json() == {"refunded": False}
    assert credits(db) == 3


@pytest.mark.parametrize("status", ["completed", "cancelled"])
def test_a_closed_lesson_can_never_mint_a_credit(client, db, seed, as_student, as_teacher, status):
    seed["lesson_past"].status = status
    db.commit()
    for _ in range(2):
        assert client.post("/v1/me/lessons/lesson-past/cancel", headers=as_student).status_code == 409
        assert client.post("/v1/me/lessons/lesson-past/move", headers=as_student, json={
            "date": TOMORROW.isoformat(), "slot": "16:00"}).status_code == 409
        for verb in ("decline", "cancel", "accept"):
            assert client.post(f"/v1/me/teacher/lessons/lesson-past/{verb}",
                               headers=as_teacher).status_code == 409
    assert credits(db) == 3
    assert states(db, "lesson-past") == ["payable"]


def test_a_group_cannot_be_cancelled_for_a_credit(client, db, seed, group, as_teacher):
    group.status = "pending"
    db.commit()
    for verb in ("decline", "cancel"):
        assert client.post(f"/v1/me/teacher/lessons/group-1/{verb}", headers=as_teacher).status_code == 409
    assert credits(db, "u-teacher") == 0


def test_moving_takes_the_new_slot_and_frees_the_old(client, db, seed, as_student):
    lid = book(client, as_student).json()["id"]
    res = client.post(f"/v1/me/lessons/{lid}/move", headers=as_student,
                      json={"date": TOMORROW.isoformat(), "slot": "17:00"})
    assert res.status_code == 200
    db.expire_all()
    assert db.get(Lesson, lid).starts_at == datetime.combine(TOMORROW, time(16), tzinfo=UTC)
    assert db.get(AvailabilitySlot, "slot-free-1").state == "free"
    assert db.get(AvailabilitySlot, "slot-free-2").state == "booked"
    assert credits(db) == 2
    assert states(db, lid) == ["held"]


def test_a_teacher_cancelling_always_refunds(client, db, seed, as_student, as_teacher):
    lid = book(client, as_student).json()["id"]
    assert client.post(f"/v1/me/teacher/lessons/{lid}/cancel", headers=as_teacher).status_code == 200
    assert credits(db) == 3
    assert states(db, lid) == ["reversed"]


# --- seeing and joining ---------------------------------------------------


def test_a_started_lesson_stays_joinable_until_it_ends(client, db, seed, as_student, as_teacher):
    lesson = seed["lesson_soon"]
    lesson.starts_at = NOW - timedelta(minutes=20)
    db.commit()
    rows = client.get("/v1/me/lessons", headers={**as_student, **EN}).json()
    assert [(r["id"], r["joinable"]) for r in rows] == [("lesson-soon", True), ("lesson-later", False)]
    assert client.get("/v1/me/teacher/next-session", headers=as_teacher).json()["id"] == "lesson-soon"

    lesson.starts_at = NOW - timedelta(hours=2)
    db.commit()
    rows = client.get("/v1/me/lessons", headers={**as_student, **EN}).json()
    assert [r["id"] for r in rows] == ["lesson-later"]
    past = client.get("/v1/me/lessons?status=past", headers={**as_student, **EN}).json()
    assert [r["id"] for r in past] == ["lesson-soon", "lesson-past"]
    assert client.post("/v1/sessions/lesson-soon/token", headers=as_student).status_code == 410


def test_no_next_session_is_null_not_an_error(client, db, seed, as_teacher):
    db.query(LedgerEntry).delete()
    db.query(Lesson).update({"status": "cancelled"})
    db.commit()
    res = client.get("/v1/me/teacher/next-session", headers=as_teacher)
    assert res.status_code == 200 and res.json() is None


def test_a_joined_group_appears_with_the_learners_lessons(client, db, seed, group, as_student):
    group.starts_at = NOW + timedelta(minutes=5)
    db.commit()
    assert client.post("/v1/group-sessions/group-1/join", headers=as_student).status_code == 201
    rows = client.get("/v1/me/lessons", headers={**as_student, **EN}).json()
    mine = next(r for r in rows if r["id"] == "group-1")
    assert mine["kind"] == "group" and mine["joinable"] is True
    assert client.get("/v1/me/lessons/group-1", headers={**as_student, **EN}).status_code == 200
    # Someone without a seat cannot see it there.
    assert client.get("/v1/me/lessons/group-1", headers=auth("u-outsider")).status_code == 404


def test_the_day_list_shows_every_lesson(client, db, seed, group, as_student, as_teacher):
    group.starts_at = datetime.combine(TOMORROW, time(8, 30), tzinfo=UTC)
    db.commit()
    book(client, as_student)
    rows = client.get(f"/v1/me/teacher/slots?day={TOMORROW}", headers={**as_teacher, **EN}).json()
    assert [(r["start"], r["state"]) for r in rows] == [
        ("09:30", "next"), ("16:00", "booked"), ("17:00", "open"), ("18:00", "blocked")
    ]


def test_a_review_needs_a_lesson_that_happened(client, seed, as_student):
    body = {"sessionId": "x", "rating": 5, "highlights": [], "comment": "Clear and patient.", "showProfile": True}
    assert client.post("/v1/sessions/lesson-later/review", json=body, headers=as_student).status_code == 409
    assert client.post("/v1/sessions/lesson-past/review", json=body, headers=as_student).status_code == 201


# --- the worker -----------------------------------------------------------


@pytest.mark.asyncio
async def test_worker_closes_attended_lessons_and_refunds_unanswered_ones(worker_db, db, seed):
    attended, unanswered = seed["lesson_soon"], seed["lesson_later"]
    attended.starts_at = NOW - timedelta(hours=1)
    attended.teacher_joined_at = attended.learner_joined_at = NOW - timedelta(hours=1)
    unanswered.starts_at = NOW - timedelta(hours=1)
    unanswered.status = "pending"
    db.commit()
    for _ in range(2):
        await worker.close_finished_lessons({})
    assert credits(db) == 4
    assert attended.status == "completed" and unanswered.status == "cancelled"
    assert states(db, "lesson-soon") == ["held"]


@pytest.mark.asyncio
async def test_a_late_cancellation_pays_the_teacher_and_an_early_one_does_not(
    worker_db, client, db, seed, as_student
):
    early = book(client, as_student).json()["id"]
    client.post(f"/v1/me/lessons/{early}/cancel", headers=as_student)
    late = seed["lesson_soon"]
    late.starts_at = datetime.now(UTC) + timedelta(hours=1)
    db.commit()
    client.post("/v1/me/lessons/lesson-soon/cancel", headers=as_student)
    for row in (db.get(Lesson, early), late):
        row.starts_at = NOW - timedelta(days=3)
    db.commit()
    await worker.settle_ledger({})
    assert states(db, early) == ["reversed"]
    assert states(db, "lesson-soon") == ["payable"]


@pytest.mark.asyncio
async def test_a_group_pays_once_per_learner_who_came(worker_db, db, seed, group):
    group.starts_at = NOW - timedelta(hours=2)
    group.teacher_joined_at = group.learner_joined_at = NOW - timedelta(hours=2)
    db.add_all([
        LessonParticipant(lesson_id="group-1", user_id="u-student", state="attended"),
        LessonParticipant(lesson_id="group-1", user_id="u-outsider", state="booked"),
    ])
    db.commit()
    for _ in range(2):
        await worker.close_finished_lessons({})
    db.expire_all()
    rows = db.query(LedgerEntry).filter(LedgerEntry.lesson_id == "group-1").all()
    # 60% of a 6,500 lesson is 3,900; the teacher keeps 85% of that.
    assert [(r.teacher_payable_xaf, r.state) for r in rows] == [(3315, "held")]


@pytest.mark.parametrize(("kind", "owed"), [("trial", 1700), ("single", 5525)])
def test_a_trial_lesson_pays_from_the_trial_price(client, db, seed, as_student, kind, owed):
    lid = book(client, as_student, type=kind).json()["id"]
    entry = db.query(LedgerEntry).filter(LedgerEntry.lesson_id == lid).one()
    assert entry.teacher_payable_xaf == owed


def test_the_trial_is_sold_once(client, db, seed, as_student, as_outsider):
    db.add(Payment(user_id="u-student", provider_ref="t1", amount_xaf=2000, credits=1,
                   status="successful"))
    db.commit()

    def offered(headers=None):
        return {x["id"] for x in client.get("/v1/web/packages", headers=headers).json()}

    assert "trial" not in offered(as_student)
    assert "trial" in offered(as_outsider) and "trial" in offered()
    res = client.post("/v1/web/checkout", json={"packageId": "trial", "phone": "670000000"},
                      headers=as_student)
    assert res.status_code == 409


# ------------------------------------------------ messages and group seats


def test_message_a_teacher_before_booking(client, db, seed, as_outsider, as_teacher):
    """One conversation per pair, open to anyone who may write to them."""
    first = client.post("/v1/me/threads", json={"teacherId": "henriette-mbassi"}, headers=as_outsider)
    assert first.status_code == 200 and first.json()["messages"] == []
    again = client.post("/v1/me/threads", json={"teacherId": "henriette-mbassi"}, headers=as_outsider)
    assert again.json()["id"] == first.json()["id"]
    own = client.post("/v1/me/threads", json={"teacherId": "henriette-mbassi"}, headers=as_teacher)
    assert own.status_code == 403
    assert client.post("/v1/me/threads", json={"teacherId": "nobody"}, headers=as_outsider).status_code == 404


def test_a_block_stops_a_new_conversation(client, db, seed, as_outsider):
    db.add(Block(blocker_id="u-teacher", blocked_id="u-outsider"))
    db.commit()
    res = client.post("/v1/me/threads", json={"teacherId": "henriette-mbassi"}, headers=as_outsider)
    assert res.status_code == 403


@pytest.mark.parametrize("hours,refunded", [(5, True), (3, False)])
def test_leaving_a_group_late_uses_the_credit(client, db, seed, group, as_student, hours, refunded):
    group.starts_at = datetime.now(UTC) + timedelta(hours=hours)
    db.commit()
    before = db.get(User, "u-student").pass_credits
    client.post(f"/v1/group-sessions/{group.id}/join", headers=as_student)
    res = client.post(f"/v1/group-sessions/{group.id}/leave", headers=as_student)
    assert res.json()["refunded"] is refunded
    db.expire_all()
    assert db.get(User, "u-student").pass_credits == (before if refunded else before - 1)


def test_search_finds_a_language_without_its_accents(client, seed):
    for words in ("douala", "EWONDO", "yaounde"):
        found = [t["id"] for t in client.get("/v1/teachers", params={"q": words}).json()]
        assert "henriette-mbassi" in found, words
