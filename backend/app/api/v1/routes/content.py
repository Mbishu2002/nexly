"""A teacher's recorded content: courses, their lessons, and quizzes.

Authoring: a teacher creates a course (a draft), adds lessons, records or
uploads each lesson's video, optionally adds a quiz, then publishes. Text is
written in one language and stored in both the `*_fr` and `*_en` columns, so
learners in either locale see what the teacher wrote.

Media: upload first through the media flow (`course_lesson` / `quiz_audio`
kinds), then attach the finished asset here. Only the teacher who owns the
course can change it, and only with their own uploads.

Every route returns the whole refreshed `TeacherContent`, so the app's
screen state is just the last response.
"""

import re
import unicodedata
import uuid

from fastapi import APIRouter, HTTPException, status

from app import catalog
from app.api.deps import CurrentTeacher, DbSession, ReqLocale
from app.core.i18n import Locale, pick
from app.models import Course, CourseLesson, CourseProgress, MediaAsset, Quiz, Teacher
from app.schemas import (
    AttachAssetIn,
    ContentCourse,
    ContentLesson,
    ContentQuestion,
    ContentQuiz,
    CourseIn,
    CourseLessonIn,
    CourseLessonPatch,
    CoursePatch,
    QuizIn,
    QuizQuestionIn,
    TeacherContent,
)

router = APIRouter(prefix="/me/teacher/content", tags=["teacher"])

_KEYS = "ABCD"


def _language(slug: str) -> str:
    if slug and slug not in catalog.LANGUAGE_BY_SLUG:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Unknown language")
    return slug


def _content(db: DbSession, teacher: Teacher, locale: Locale) -> TeacherContent:
    courses = (
        db.query(Course)
        .filter(Course.teacher_id == teacher.id)
        .order_by(Course.title_fr)
        .all()
    )
    course_ids = [c.id for c in courses]
    lessons = (
        db.query(CourseLesson)
        .filter(CourseLesson.course_id.in_(course_ids))
        .order_by(CourseLesson.course_id, CourseLesson.position)
        .all()
        if course_ids
        else []
    )
    by_course: dict[str, list[CourseLesson]] = {}
    for lesson in lessons:
        by_course.setdefault(lesson.course_id, []).append(lesson)

    quizzes = db.query(Quiz).filter(Quiz.course_id.in_(course_ids)).all() if course_ids else []
    quiz_of = {q.course_id: q.id for q in quizzes}
    enrolled: dict[str, int] = {}
    if course_ids:
        for (cid,) in db.query(CourseProgress.course_id).filter(
            CourseProgress.course_id.in_(course_ids)
        ):
            enrolled[cid] = enrolled.get(cid, 0) + 1

    return TeacherContent(
        courses=[
            ContentCourse(
                id=c.id,
                title=pick(c, "title", locale),
                description=pick(c, "description", locale),
                level=c.level,
                minutes=c.minutes_per_lesson,
                published=c.is_published,
                language=c.language_slug,
                enrolled=enrolled.get(c.id, 0),
                quizId=quiz_of.get(c.id),
                lessons=[
                    ContentLesson(
                        id=lesson.id,
                        position=lesson.position,
                        title=pick(lesson, "title", locale),
                        minutes=lesson.minutes,
                        assetId=lesson.media_asset_id,
                    )
                    for lesson in by_course.get(c.id, [])
                ],
            )
            for c in courses
        ],
        quizzes=[
            ContentQuiz(
                id=q.id,
                title=pick(q, "title", locale),
                questions=[
                    ContentQuestion(
                        id=raw.get("id", str(i)),
                        prompt=raw.get(f"prompt_{locale}") or raw.get("prompt_fr", ""),
                        audioAssetId=raw.get("audio_asset_id"),
                        options=[o.get("word", "") for o in raw.get("options", [])],
                        correct=raw.get("correct", "A"),
                    )
                    for i, raw in enumerate(q.questions or [])
                ],
            )
            for q in quizzes
        ],
    )


def _own_ready_asset(db: DbSession, teacher: Teacher, asset_id: str, kind: str) -> MediaAsset:
    asset = db.get(MediaAsset, asset_id)
    if asset is None or asset.owner_id != teacher.user_id or asset.kind != kind:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "File not found")
    if asset.status not in {"uploaded", "processing", "ready"}:
        raise HTTPException(status.HTTP_409_CONFLICT, "Upload is not finished")
    return asset


def _own_course(db: DbSession, teacher: Teacher, course_id: str) -> Course:
    course = db.get(Course, course_id)
    if course is None or course.teacher_id != teacher.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Course not found")
    return course


def _own_lesson(db: DbSession, teacher: Teacher, lesson_id: str) -> tuple[CourseLesson, Course]:
    lesson = db.get(CourseLesson, lesson_id)
    course = db.get(Course, lesson.course_id) if lesson else None
    if lesson is None or course is None or course.teacher_id != teacher.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lesson not found")
    return lesson, course


def _own_quiz(db: DbSession, teacher: Teacher, quiz_id: str) -> Quiz:
    quiz = db.get(Quiz, quiz_id)
    course = db.get(Course, quiz.course_id) if quiz and quiz.course_id else None
    if quiz is None or course is None or course.teacher_id != teacher.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Quiz not found")
    return quiz


def _enrolments(db: DbSession, course_id: str) -> int:
    return db.query(CourseProgress).filter(CourseProgress.course_id == course_id).count()


def _slug(text: str) -> str:
    ascii_ = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", ascii_.lower()).strip("-")[:60] or "course"


def _lessons(db: DbSession, course_id: str) -> list[CourseLesson]:
    return (
        db.query(CourseLesson)
        .filter(CourseLesson.course_id == course_id)
        .order_by(CourseLesson.position)
        .all()
    )


def _renumber(db: DbSession, course: Course) -> None:
    """Positions 1..n with no gaps, and the course's cached count to match."""
    rows = _lessons(db, course.id)
    for i, row in enumerate(rows, start=1):
        row.position = i
    course.lesson_count = len(rows)


# --------------------------------------------------------------------------
# Read
# --------------------------------------------------------------------------


@router.get("", response_model=TeacherContent)
def get_content(db: DbSession, teacher: CurrentTeacher, locale: ReqLocale) -> TeacherContent:
    return _content(db, teacher, locale)


# --------------------------------------------------------------------------
# Courses
# --------------------------------------------------------------------------


@router.post("/courses", response_model=TeacherContent, status_code=status.HTTP_201_CREATED)
def create_course(
    body: CourseIn, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale
) -> TeacherContent:
    """A new course, as an unpublished draft."""
    title, description = body.title.strip(), body.description.strip()
    db.add(
        Course(
            # Readable and unique: the slug alone could collide between teachers.
            id=f"{_slug(title)}-{uuid.uuid4().hex[:6]}",
            teacher_id=teacher.id,
            title_fr=title,
            title_en=title,
            description_fr=description,
            description_en=description,
            level=body.level.strip() or "A1",
            language_slug=_language(body.language),
            minutes_per_lesson=body.minutes,
            lesson_count=0,
            is_published=False,
        )
    )
    db.commit()
    return _content(db, teacher, locale)


@router.patch("/courses/{course_id}", response_model=TeacherContent)
def update_course(
    course_id: str, body: CoursePatch, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale
) -> TeacherContent:
    course = _own_course(db, teacher, course_id)
    if body.title is not None:
        course.title_fr = course.title_en = body.title.strip()
    if body.description is not None:
        course.description_fr = course.description_en = body.description.strip()
    if body.level is not None:
        course.level = body.level.strip() or course.level
    if body.minutes is not None:
        course.minutes_per_lesson = body.minutes
    if body.language is not None:
        course.language_slug = _language(body.language)
    if body.published is not None:
        if body.published and not _lessons(db, course.id):
            raise HTTPException(status.HTTP_409_CONFLICT, "Add a lesson before publishing")
        if body.published and not any(x.media_asset_id for x in _lessons(db, course.id)):
            raise HTTPException(status.HTTP_409_CONFLICT, "Add a video before publishing")
        course.is_published = body.published
    db.commit()
    return _content(db, teacher, locale)


@router.delete("/courses/{course_id}", response_model=TeacherContent)
def delete_course(
    course_id: str, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale
) -> TeacherContent:
    """Delete a course nobody has started. Once learners have enrolled, it can
    only be unpublished, so their progress and access stay intact."""
    course = _own_course(db, teacher, course_id)
    if _enrolments(db, course.id):
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Learners are enrolled. Unpublish the course instead."
        )
    db.query(Quiz).filter(Quiz.course_id == course.id).delete()
    db.query(CourseLesson).filter(CourseLesson.course_id == course.id).delete()
    db.delete(course)
    db.commit()
    return _content(db, teacher, locale)


# --------------------------------------------------------------------------
# Course lessons
# --------------------------------------------------------------------------


@router.post(
    "/courses/{course_id}/lessons",
    response_model=TeacherContent,
    status_code=status.HTTP_201_CREATED,
)
def add_course_lesson(
    course_id: str, body: CourseLessonIn, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale
) -> TeacherContent:
    """Append a lesson. Its video is attached afterwards (PUT .../video)."""
    course = _own_course(db, teacher, course_id)
    title = body.title.strip()
    db.add(
        CourseLesson(
            course_id=course.id,
            position=len(_lessons(db, course.id)) + 1,
            title_fr=title,
            title_en=title,
            minutes=body.minutes,
        )
    )
    db.flush()
    _renumber(db, course)
    db.commit()
    return _content(db, teacher, locale)


@router.patch("/course-lessons/{lesson_id}", response_model=TeacherContent)
def update_course_lesson(
    lesson_id: str,
    body: CourseLessonPatch,
    db: DbSession,
    teacher: CurrentTeacher,
    locale: ReqLocale,
) -> TeacherContent:
    lesson, _ = _own_lesson(db, teacher, lesson_id)
    if body.title is not None:
        lesson.title_fr = lesson.title_en = body.title.strip()
    if body.minutes is not None:
        lesson.minutes = body.minutes
    db.commit()
    return _content(db, teacher, locale)


@router.delete("/course-lessons/{lesson_id}", response_model=TeacherContent)
def delete_course_lesson(
    lesson_id: str, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale
) -> TeacherContent:
    """Remove a lesson. Refused once learners are enrolled: progress is a
    count of lessons watched in order, so removing one would shift it."""
    lesson, course = _own_lesson(db, teacher, lesson_id)
    if _enrolments(db, course.id):
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Learners are enrolled. Lessons can no longer be removed."
        )
    db.delete(lesson)
    db.flush()
    _renumber(db, course)
    if course.lesson_count == 0:
        course.is_published = False
    db.commit()
    return _content(db, teacher, locale)


@router.put("/course-lessons/{lesson_id}/video", response_model=TeacherContent)
def attach_lesson_video(
    lesson_id: str, body: AttachAssetIn, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale
) -> TeacherContent:
    lesson, _ = _own_lesson(db, teacher, lesson_id)
    asset = _own_ready_asset(db, teacher, body.assetId, "course_lesson")
    lesson.media_asset_id = asset.id
    db.commit()
    return _content(db, teacher, locale)


# --------------------------------------------------------------------------
# Quizzes: at most one per course, as the learner's course screen shows one.
# --------------------------------------------------------------------------


@router.post(
    "/courses/{course_id}/quiz",
    response_model=TeacherContent,
    status_code=status.HTTP_201_CREATED,
)
def create_quiz(
    course_id: str, body: QuizIn, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale
) -> TeacherContent:
    course = _own_course(db, teacher, course_id)
    if db.query(Quiz).filter(Quiz.course_id == course.id).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "This course already has a quiz")
    # Same id as the course where free, as the seeded quizzes do.
    quiz_id = course.id
    if db.get(Quiz, quiz_id) is not None:
        quiz_id = f"{course.id[:70]}-q{uuid.uuid4().hex[:4]}"
    title = body.title.strip()
    db.add(Quiz(id=quiz_id, course_id=course.id, title_fr=title, title_en=title, questions=[]))
    db.commit()
    return _content(db, teacher, locale)


@router.delete("/quizzes/{quiz_id}", response_model=TeacherContent)
def delete_quiz(
    quiz_id: str, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale
) -> TeacherContent:
    db.delete(_own_quiz(db, teacher, quiz_id))
    db.commit()
    return _content(db, teacher, locale)


@router.post(
    "/quizzes/{quiz_id}/questions",
    response_model=TeacherContent,
    status_code=status.HTTP_201_CREATED,
)
def add_question(
    quiz_id: str, body: QuizQuestionIn, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale
) -> TeacherContent:
    """Append a listening question. Record its clip afterwards
    (PUT .../questions/{id}/audio): learners hear it before answering."""
    quiz = _own_quiz(db, teacher, quiz_id)
    if body.correct >= len(body.options):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "The right answer must be one of the options"
        )
    questions = [dict(q) for q in (quiz.questions or [])]
    if len(questions) >= 30:
        raise HTTPException(status.HTTP_409_CONFLICT, "A quiz holds up to 30 questions")

    def both(key: str, value: str) -> dict:
        return {f"{key}_fr": value, f"{key}_en": value}

    explanation = body.explanation.strip()
    questions.append(
        {
            "id": f"q-{uuid.uuid4().hex[:8]}",
            **both("prompt", body.prompt.strip()),
            **both("instruction", body.instruction.strip()),
            "speaker": {
                "name": teacher.name,
                "credential_fr": teacher.credential_fr,
                "credential_en": teacher.credential_en,
            },
            "toneHint": {},
            "clipLength": "",
            "options": [
                {
                    "key": _KEYS[i],
                    "word": o.word.strip(),
                    **both("tone", o.tone.strip()),
                    **both("meaning", o.meaning.strip()),
                }
                for i, o in enumerate(body.options)
            ],
            "correct": _KEYS[body.correct],
            "xp": body.xp,
            "successLabel_fr": "Bonne réponse !",
            "successLabel_en": "Correct!",
            **both("successHint", ""),
            "fact": {**both("title", ""), **both("body", explanation)} if explanation else {},
        }
    )
    # Reassign: JSON columns do not track in-place mutation.
    quiz.questions = questions
    db.commit()
    return _content(db, teacher, locale)


@router.delete("/quizzes/{quiz_id}/questions/{question_id}", response_model=TeacherContent)
def delete_question(
    quiz_id: str, question_id: str, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale
) -> TeacherContent:
    quiz = _own_quiz(db, teacher, quiz_id)
    questions = [dict(q) for q in (quiz.questions or [])]
    kept = [q for q in questions if q.get("id") != question_id]
    if len(kept) == len(questions):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Question not found")
    quiz.questions = kept
    db.commit()
    return _content(db, teacher, locale)


@router.put("/quizzes/{quiz_id}/questions/{question_id}/audio", response_model=TeacherContent)
def attach_question_audio(
    quiz_id: str,
    question_id: str,
    body: AttachAssetIn,
    db: DbSession,
    teacher: CurrentTeacher,
    locale: ReqLocale,
) -> TeacherContent:
    quiz = _own_quiz(db, teacher, quiz_id)
    asset = _own_ready_asset(db, teacher, body.assetId, "quiz_audio")

    questions = [dict(q) for q in (quiz.questions or [])]
    target = next((q for q in questions if q.get("id") == question_id), None)
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Question not found")
    target["audio_asset_id"] = asset.id
    # Reassign: JSON columns do not track in-place mutation.
    quiz.questions = questions
    db.commit()
    return _content(db, teacher, locale)
