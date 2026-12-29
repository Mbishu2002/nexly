"""The dev seed is the app's only demo data, so every screen must render from it.

Runs `app.db.seed.seed` on an empty database and walks each endpoint the app
calls, as the seeded learner and the seeded teacher.
"""

import pytest

from app.db.seed import seed
from tests.conftest import auth

EN = {"Accept-Language": "en"}


@pytest.fixture(name="seeded")
def seeded_fixture(db):
    seed(db)
    # Idempotent: a second run must not fail on existing rows.
    seed(db)
    return db


def test_learner_screens_have_data(client, seeded):
    h = {**auth("u-franck"), **EN}

    assert len(client.get("/v1/teachers", headers=h).json()) == 9
    assert client.get("/v1/teachers/henriette-mbassi/reviews", headers=h).json()
    assert client.get("/v1/teachers/henriette-mbassi/availability", headers=h).json()

    # "Next available" names the first time the booking page offers.
    shown = client.get("/v1/teachers/nadine-bella", headers=h).json()["availability"]
    first = client.get("/v1/teachers/nadine-bella/availability", headers=h).json()[0]
    assert shown["value"].endswith(first["slots"][0])

    student = client.get("/v1/me/student", headers=h).json()
    assert student["languages"] == ["Douala", "Ewondo"]

    courses = client.get("/v1/me/courses", headers=h).json()
    assert len(courses) == 8
    detail = client.get("/v1/me/courses/douala-foundations", headers=h).json()
    assert len(detail["lessons"]) == 6 and detail["quizId"] == "douala-foundations"

    quiz = client.get("/v1/quizzes/douala-foundations", headers=h).json()
    assert len(quiz["questions"]) == 5
    assert quiz["questions"][0]["options"][0]["tone"] == "Level tone"

    upcoming = client.get("/v1/me/lessons?status=upcoming", headers=h).json()
    assert {x["id"] for x in upcoming} >= {"lesson-today", "lesson-thursday"}
    assert client.get("/v1/me/lessons/lesson-today", headers=h).json()["joinable"] is True

    threads = client.get("/v1/me/threads", headers=h).json()
    assert len(threads) == 5
    assert sum(t["unread"] for t in threads) == 2

    past = client.get("/v1/me/lessons?status=past", headers=h).json()
    assert len(past) == 10
    assert [x["id"] for x in past if x["status"] == "cancelled"] == ["lesson-cancelled"]
    note = client.get("/v1/me/lessons/lesson-past-0", headers=h).json()["teacherNote"]
    assert note.startswith("Remember")
    assert all(t["avatar"] for t in client.get("/v1/teachers", headers=h).json())

    groups = client.get("/v1/group-sessions", headers=h).json()
    by_id = {g["id"]: g for g in groups}
    assert by_id["group-tales"]["seatsLeft"] == 0
    assert by_id["group-comedy"]["joined"] is True

    classroom = client.get("/v1/sessions/lesson-today/classroom", headers=h).json()
    assert len(classroom["vocab"]) == 4
    assert client.get("/v1/me/settings", headers=h).json()["email"] == "franck@nexly.dev"


def test_teacher_screens_have_data(client, seeded):
    h = {**auth("u-henriette-mbassi"), **EN}

    assert client.get("/v1/me/teacher", headers=h).status_code == 200
    nxt = client.get("/v1/me/teacher/next-session", headers=h).json()
    assert nxt["id"] == "lesson-today" and nxt["studentId"] == "u-franck"

    learners = client.get("/v1/me/teacher/learners", headers=h).json()
    statuses = {x["name"]: x["status"] for x in learners}
    assert statuses == {
        "Franck Bishu": "active",
        "Alain Nguemo": "active",
        "Valérie Essomba": "pending",
        "Marcelle Kuate": "new",
        "Christian Dipoko": "inactive",
    }

    detail = client.get("/v1/me/teacher/learners/u-alain", headers=h).json()
    assert detail["threadId"] == "thread-alain"

    earnings = client.get("/v1/me/teacher/earnings", headers=h).json()
    assert earnings["wallet"]["available"] > 0 and earnings["wallet"]["escrow"] > 0
    assert len(earnings["accounts"]) == 2

    # Two requests to answer, and slots to show today whatever the weekday.
    from datetime import UTC, datetime

    from app.models import AvailabilitySlot, Lesson

    assert seeded.query(Lesson).filter_by(teacher_id="henriette-mbassi", status="pending").count() == 2
    today = datetime.now(UTC).date()
    assert seeded.query(AvailabilitySlot).filter_by(teacher_id="henriette-mbassi", day=today).count() == 3

    # The teacher can read their side of the conversations.
    assert len(client.get("/v1/me/threads", headers=h).json()) == 5


def test_seed_covers_every_catalogue_language(client, seeded):
    """Every language onboarding offers has at least one bookable teacher, so
    the site and the app never promise lessons nobody can give."""
    langs = client.get("/v1/onboarding", headers=EN).json()["languages"]
    assert {lang["kind"] for lang in langs} == {"heritage", "international"}
    empty = [lang["slug"] for lang in langs if lang["tutors"] == 0]
    assert not empty


def test_language_filters_split_heritage_and_international(client, seeded):
    h = {**auth("u-franck"), **EN}
    ids = lambda f: {t["id"] for t in client.get(f"/v1/teachers?filter={f}", headers=h).json()}  # noqa: E731
    assert ids("cameroonian") == {"henriette-mbassi", "marc-aurel-tchouente", "nadine-bella",
                                  "samuel-nlend", "boris-ngassa"}
    assert ids("exam") == {"estelle-ngo-biyong", "kevin-tabi", "brice-fotso", "grace-enow"}
    assert ids("bilingual") == {"estelle-ngo-biyong", "kevin-tabi"}


def test_every_figure_adds_up(client, seeded):
    """Totals on the pages equal the rows behind them."""
    from app.models import (
        FavoriteTeacher,
        LedgerEntry,
        Lesson,
        LessonParticipant,
        Payment,
        Payout,
        Review,
        Teacher,
        User,
    )

    db = seeded
    for teacher in db.query(Teacher):
        stars = [r.rating for r in db.query(Review).filter_by(teacher_id=teacher.id)]
        assert len(stars) == teacher.reviews_count >= 4, teacher.id
        assert float(teacher.rating) == round(sum(stars) / len(stars), 2), teacher.id

    franck = db.get(User, "u-franck")
    lessons = db.query(Lesson).filter_by(student_id=franck.id).all()
    taken = [x for x in lessons if x.status == "completed"]
    assert franck.lessons_taken == len(taken)
    assert franck.minutes_learned == sum(x.duration_minutes for x in taken)
    for person in ("franck", "alain", "valerie", "marcelle", "christian"):
        user = db.get(User, f"u-{person}")
        bought = sum(p.credits for p in db.query(Payment).filter_by(
            user_id=user.id, status="successful"))
        booked = db.query(Lesson).filter(
            Lesson.student_id == user.id, Lesson.status != "cancelled").count()
        seats = db.query(LessonParticipant).filter_by(user_id=user.id).count()
        assert user.pass_credits == bought - booked - seats > 0, person
    assert db.query(FavoriteTeacher).filter_by(user_id=franck.id).count() == 3

    # A withdrawal is the exact sum of its entries; a failed one keeps none.
    payouts = db.query(Payout).all()
    assert [p.status for p in payouts].count("paid") == 3
    for payout in payouts:
        entries = db.query(LedgerEntry).filter_by(payout_id=payout.id).all()
        total = sum(e.teacher_payable_xaf for e in entries)
        assert total == (payout.amount_xaf if payout.status == "paid" else 0)
        assert payout.amount_xaf > 0
        assert all(e.lesson_id and e.state == "paid" for e in entries)

    h = {**auth("u-henriette-mbassi"), **EN}
    assert len(client.get("/v1/me/teacher/statements", headers=h).json()) >= 3
    assert len(client.get("/v1/me/teacher/materials", headers=h).json()) == 5


def test_demo_media_opens(client, seeded):
    """Clips and files are really there: on the website, not in a bucket."""
    from pathlib import Path

    from app.models import MediaAsset

    public = Path(__file__).parents[2] / "web/public"
    for asset in seeded.query(MediaAsset):
        path = asset.storage_key.split("/demo/")[1].split("?")[0]
        assert (public / "demo" / path).is_file(), asset.storage_key

    h = {**auth("u-franck"), **EN}
    course = client.get("/v1/me/courses/douala-foundations", headers=h).json()
    clip = next(x["assetId"] for x in course["lessons"] if x["assetId"])
    assert ".mp4" in client.get(f"/v1/media/{clip}", headers=h).json()["url"]
    for quiz in ("ewondo-proverbs", "camfranglais-street", "ielts-writing"):
        assert len(client.get(f"/v1/quizzes/{quiz}", headers=h).json()["questions"]) == 5


def test_admin_desk_has_work(client, seeded):
    h = {**auth("u-admin"), **EN}
    queue = client.get("/v1/admin/queue", headers=h).json()
    assert {"open", "dismissed", "actioned"} == {x["status"] for x in queue}
    rows = client.get("/v1/admin/applications", headers=h).json()
    assert sorted(a["status"] for a in rows) == ["approved", "pending", "pending", "rejected"]
    assert all(a["introVideoUrl"] for a in rows)
    assert len(client.get("/v1/admin/audit", headers=h).json()) == 4
    assert len(client.get("/v1/admin/payouts", headers=h).json()) == 4
    assert len(client.get("/v1/admin/payments", headers=h).json()) == 10
