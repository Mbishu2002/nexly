"""A teacher's recorded content: course lesson videos and quiz audio.

Upload first through the media flow (`course_lesson` / `quiz_audio` kinds),
then attach the finished asset here. Only the teacher who owns the course can
attach, and only their own uploads.
"""

from fastapi import APIRouter, HTTPException, status

from app.api.deps import CurrentTeacher, DbSession, ReqLocale
from app.core.i18n import Locale, pick
from app.models import Course, CourseLesson, MediaAsset, Quiz, Teacher
from app.schemas import (
    AttachAssetIn,
    ContentCourse,
    ContentLesson,
    ContentQuestion,
    ContentQuiz,
    TeacherContent,
)

router = APIRouter(prefix="/me/teacher/content", tags=["teacher"])


def _content(db: DbSession, teacher: Teacher, locale: Locale) -> TeacherContent:
    courses = (
        db.query(Course).filter(Course.teacher_id == teacher.id).order_by(Course.title_fr).all()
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

    return TeacherContent(
        courses=[
            ContentCourse(
                id=c.id,
                title=pick(c, "title", locale),
                published=c.is_published,
                lessons=[
                    ContentLesson(
                        id=lesson.id,
                        position=lesson.position,
                        title=pick(lesson, "title", locale),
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


@router.get("", response_model=TeacherContent)
def get_content(db: DbSession, teacher: CurrentTeacher, locale: ReqLocale) -> TeacherContent:
    return _content(db, teacher, locale)


@router.put("/course-lessons/{lesson_id}/video", response_model=TeacherContent)
def attach_lesson_video(
    lesson_id: str, body: AttachAssetIn, db: DbSession, teacher: CurrentTeacher, locale: ReqLocale
) -> TeacherContent:
    lesson = db.get(CourseLesson, lesson_id)
    course = db.get(Course, lesson.course_id) if lesson else None
    if lesson is None or course is None or course.teacher_id != teacher.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Lesson not found")
    asset = _own_ready_asset(db, teacher, body.assetId, "course_lesson")
    lesson.media_asset_id = asset.id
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
    quiz = db.get(Quiz, quiz_id)
    course = db.get(Course, quiz.course_id) if quiz and quiz.course_id else None
    if quiz is None or course is None or course.teacher_id != teacher.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Quiz not found")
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
