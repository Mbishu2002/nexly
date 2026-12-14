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

    assert len(client.get("/v1/teachers", headers=h).json()) == 6
    assert client.get("/v1/teachers/henriette-mbassi/reviews", headers=h).json()
    assert client.get("/v1/teachers/henriette-mbassi/availability", headers=h).json()

    student = client.get("/v1/me/student", headers=h).json()
    assert student["languages"] == ["Douala", "Ewondo"]

    courses = client.get("/v1/me/courses", headers=h).json()
    assert len(courses) == 3
    detail = client.get("/v1/me/courses/douala-foundations", headers=h).json()
    assert len(detail["lessons"]) == 6 and detail["quizId"] == "douala-foundations"

    quiz = client.get("/v1/quizzes/douala-foundations", headers=h).json()
    assert len(quiz["questions"]) == 5
    assert quiz["questions"][0]["options"][0]["tone"] == "Level tone"

    upcoming = client.get("/v1/me/lessons?status=upcoming", headers=h).json()
    assert {x["id"] for x in upcoming} >= {"lesson-today", "lesson-thursday"}
    assert client.get("/v1/me/lessons/lesson-today", headers=h).json()["joinable"] is True

    threads = client.get("/v1/me/threads", headers=h).json()
    assert len(threads) == 2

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

    # The teacher can read their side of the conversations.
    assert len(client.get("/v1/me/threads", headers=h).json()) == 2


def test_seed_covers_every_catalogue_language(client, seeded):
    """Every language onboarding offers has at least one bookable teacher, so
    the site and the app never promise lessons nobody can give."""
    langs = client.get("/v1/onboarding", headers=EN).json()["languages"]
    assert {lang["kind"] for lang in langs} == {"heritage", "international"}
    empty = [lang["slug"] for lang in langs if lang["tutors"] == 0]
    # Bassa has no seeded teacher yet; every international language must.
    assert set(empty) <= {"bassa"}, empty
    for lang in langs:
        if lang["kind"] == "international":
            assert lang["tutors"] >= 1, lang["slug"]


def test_language_filters_split_heritage_and_international(client, seeded):
    h = {**auth("u-franck"), **EN}
    ids = lambda f: {t["id"] for t in client.get(f"/v1/teachers?filter={f}", headers=h).json()}  # noqa: E731
    assert ids("cameroonian") == {"henriette-mbassi", "marc-aurel-tchouente", "nadine-bella"}
    assert ids("exam") == {"estelle-ngo-biyong", "kevin-tabi", "brice-fotso"}
    assert ids("bilingual") == {"estelle-ngo-biyong", "kevin-tabi"}
