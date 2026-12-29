"""Teachers create courses, lessons and quizzes (routes/content.py)."""

from app.models import CourseLesson, CourseProgress, MediaAsset

EN = {"Accept-Language": "en"}
BASE = "/v1/me/teacher/content"


def _course(content, title):
    return next(c for c in content["courses"] if c["title"] == title)


def test_course_lifecycle_draft_lessons_publish(client, db, as_teacher, as_student):
    res = client.post(
        f"{BASE}/courses",
        json={
            "title": "Bassa pour débutants",
            "description": "Bases",
            "level": "A0",
            "minutes": 12,
        },
        headers=as_teacher,
    )
    assert res.status_code == 201
    course = _course(res.json(), "Bassa pour débutants")
    assert course["id"].startswith("bassa-pour-debutants-")
    assert course["published"] is False and course["lessons"] == [] and course["level"] == "A0"
    cid = course["id"]

    # A draft is invisible to learners, and an empty course cannot go live.
    assert client.get(f"/v1/me/courses/{cid}", headers=as_student).status_code == 404
    assert (
        client.patch(
            f"{BASE}/courses/{cid}", json={"published": True}, headers=as_teacher
        ).status_code
        == 409
    )

    for title in ("Salutations", "La famille", "Les nombres"):
        client.post(
            f"{BASE}/courses/{cid}/lessons",
            json={"title": title, "minutes": 10},
            headers=as_teacher,
        )
    lessons = _course(client.get(BASE, headers=as_teacher).json(), "Bassa pour débutants")[
        "lessons"
    ]
    assert [(lesson["position"], lesson["title"]) for lesson in lessons] == [
        (1, "Salutations"),
        (2, "La famille"),
        (3, "Les nombres"),
    ]

    # Removing one closes the gap.
    res = client.delete(f"{BASE}/course-lessons/{lessons[1]['id']}", headers=as_teacher)
    assert [
        lesson["position"] for lesson in _course(res.json(), "Bassa pour débutants")["lessons"]
    ] == [1, 2]

    res = client.patch(
        f"{BASE}/course-lessons/{lessons[0]['id']}", json={"title": "Bonjour"}, headers=as_teacher
    )
    assert _course(res.json(), "Bassa pour débutants")["lessons"][0]["title"] == "Bonjour"

    # Nor can one with no video to watch.
    publish = {"json": {"published": True}, "headers": as_teacher}
    assert client.patch(f"{BASE}/courses/{cid}", **publish).status_code == 409
    db.add(MediaAsset(id="v1", owner_id="u-teacher", kind="course_lesson", storage_key="v/1",
                      status="ready"))
    db.flush()
    db.get(CourseLesson, lessons[0]["id"]).media_asset_id = "v1"
    db.commit()
    assert client.patch(f"{BASE}/courses/{cid}", **publish).status_code == 200
    # Published: learners see it in either locale, with the right lesson count.
    detail = client.get(f"/v1/me/courses/{cid}", headers={**as_student, **EN}).json()
    assert detail["title"] == "Bassa pour débutants" and len(detail["lessons"]) == 2
    listed = next(
        c for c in client.get("/v1/me/courses", headers=as_student).json() if c["id"] == cid
    )
    assert listed["lessons"] == 2


def test_enrolled_course_is_protected(client, db, as_teacher, as_student):
    cid = _course(
        client.post(f"{BASE}/courses", json={"title": "Protégé"}, headers=as_teacher).json(),
        "Protégé",
    )["id"]
    lid = _course(
        client.post(
            f"{BASE}/courses/{cid}/lessons", json={"title": "Une"}, headers=as_teacher
        ).json(),
        "Protégé",
    )["lessons"][0]["id"]
    db.add(CourseProgress(course_id=cid, user_id="u-student", completed_lessons=0))
    db.commit()

    assert client.delete(f"{BASE}/course-lessons/{lid}", headers=as_teacher).status_code == 409
    assert client.delete(f"{BASE}/courses/{cid}", headers=as_teacher).status_code == 409
    # Unpublishing is always allowed.
    assert (
        client.patch(
            f"{BASE}/courses/{cid}", json={"published": False}, headers=as_teacher
        ).status_code
        == 200
    )


def test_quiz_authoring_round_trip(client, db, as_teacher, as_student):
    cid = _course(
        client.post(f"{BASE}/courses", json={"title": "Quiz course"}, headers=as_teacher).json(),
        "Quiz course",
    )["id"]
    res = client.post(f"{BASE}/courses/{cid}/lessons", json={"title": "L1"}, headers=as_teacher)
    db.add(MediaAsset(id="v2", owner_id="u-teacher", kind="course_lesson", storage_key="v/2",
                      status="ready"))
    db.flush()
    db.get(CourseLesson, _course(res.json(), "Quiz course")["lessons"][0]["id"]).media_asset_id = "v2"
    db.commit()

    res = client.post(f"{BASE}/courses/{cid}/quiz", json={"title": "Tons"}, headers=as_teacher)
    assert res.status_code == 201
    qid = _course(res.json(), "Quiz course")["quizId"]
    assert qid == cid
    assert (
        client.post(
            f"{BASE}/courses/{cid}/quiz", json={"title": "Again"}, headers=as_teacher
        ).status_code
        == 409
    )

    question = {
        "prompt": "Which word means child?",
        "options": [{"word": "Muna", "meaning": "Child"}, {"word": "Múna", "meaning": "Inside"}],
        "correct": 0,
        "explanation": "Level tone.",
    }
    bad = {**question, "correct": 3}
    assert (
        client.post(f"{BASE}/quizzes/{qid}/questions", json=bad, headers=as_teacher).status_code
        == 422
    )
    res = client.post(f"{BASE}/quizzes/{qid}/questions", json=question, headers=as_teacher)
    q = next(x for x in res.json()["quizzes"] if x["id"] == qid)["questions"][0]
    assert q["options"] == ["Muna", "Múna"] and q["correct"] == "A" and q["audioAssetId"] is None

    client.patch(f"{BASE}/courses/{cid}", json={"published": True}, headers=as_teacher)
    played = client.get(f"/v1/quizzes/{qid}", headers={**as_student, **EN}).json()
    assert played["questions"][0]["prompt"] == "Which word means child?"
    assert played["questions"][0]["fact"]["body"] == "Level tone."
    assert client.get(f"/v1/me/courses/{cid}", headers=as_student).json()["quizId"] == qid

    res = client.delete(f"{BASE}/quizzes/{qid}/questions/{q['id']}", headers=as_teacher)
    assert next(x for x in res.json()["quizzes"] if x["id"] == qid)["questions"] == []


def test_authoring_is_owner_only(client, as_teacher, as_student):
    cid = _course(
        client.post(f"{BASE}/courses", json={"title": "Mine"}, headers=as_teacher).json(), "Mine"
    )["id"]
    assert (
        client.post(f"{BASE}/courses", json={"title": "x"}, headers=as_student).status_code == 403
    )
    assert (
        client.patch(f"{BASE}/courses/{cid}", json={"title": "x"}, headers=as_student).status_code
        == 403
    )
    assert (
        client.patch(f"{BASE}/courses/nope", json={"title": "x"}, headers=as_teacher).status_code
        == 404
    )
