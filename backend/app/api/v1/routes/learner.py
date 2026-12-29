"""Learner-side account routes: the Profile tab, settings and recorded courses."""

from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, HTTPException, status

from app import catalog
from app.api.deps import CurrentUser, DbSession, ReqLocale
from app.catalog import t
from app.core.i18n import pick
from app.models import Course, CourseLesson, CourseProgress, Notification, Quiz, Teacher
from app.schemas import (
    AccountSettings,
    AccountSettingsIn,
    CourseDetail,
    CourseLessonOut,
    CourseOut,
    CourseProgressIn,
    NotificationPrefs,
    Student,
)

router = APIRouter(prefix="/me", tags=["learner"])


@router.get("/student", response_model=Student)
def get_student(db: DbSession, user: CurrentUser, locale: ReqLocale) -> Student:
    # Display names of the languages picked during onboarding, in the order
    # they were chosen.
    names = {lang["slug"]: t(lang["name"], locale) for lang in catalog.LANGUAGES}
    languages = [names[slug] for slug in (user.learning_languages or []) if slug in names]

    return Student(
        name=user.name,
        level=user.level,
        streak=user.streak,
        minutesLearned=user.minutes_learned,
        lessonsTaken=user.lessons_taken,
        passCredits=user.pass_credits,
        languages=languages,
        isTeacher=user.teacher is not None,
        avatar=user.photo or (user.teacher.photo if user.teacher else None),
        unreadNotifications=db.query(Notification)
        .filter(Notification.user_id == user.id, Notification.read_at.is_(None))
        .count(),
    )


@router.get("/courses", response_model=list[CourseOut])
def list_courses(db: DbSession, user: CurrentUser, locale: ReqLocale) -> list[CourseOut]:
    rows = (
        db.query(Course, CourseProgress)
        .outerjoin(
            CourseProgress,
            (CourseProgress.course_id == Course.id) & (CourseProgress.user_id == user.id),
        )
        .filter(Course.is_published.is_(True))
        .all()
    )

    return [
        CourseOut(
            id=course.id,
            title=pick(course, "title", locale),
            teacher=_teacher_name(db, course.teacher_id),
            level=course.level,
            lessons=course.lesson_count,
            completed=progress.completed_lessons if progress else 0,
            minutes=course.minutes_per_lesson,
            enrolled=progress is not None,
            cover=course.cover_url,
            language=catalog.language_name(course.language_slug, locale),
        )
        for course, progress in rows
    ]


def _teacher_name(db: DbSession, teacher_id: str) -> str:
    teacher = db.get(Teacher, teacher_id)
    return teacher.name if teacher else ""


def _published_course(db: DbSession, course_id: str) -> Course:
    course = db.get(Course, course_id)
    if course is None or not course.is_published:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Course not found")
    return course


def _progress(db: DbSession, course_id: str, user_id: str) -> CourseProgress | None:
    return (
        db.query(CourseProgress)
        .filter(CourseProgress.course_id == course_id, CourseProgress.user_id == user_id)
        .one_or_none()
    )


def _course_detail(
    db: DbSession, course: Course, user_id: str, locale: str
) -> CourseDetail:
    progress = _progress(db, course.id, user_id)
    completed = progress.completed_lessons if progress else 0
    lessons = (
        db.query(CourseLesson)
        .filter(CourseLesson.course_id == course.id)
        .order_by(CourseLesson.position)
        .all()
    )
    quiz = db.query(Quiz).filter(Quiz.course_id == course.id).first()

    return CourseDetail(
        id=course.id,
        title=pick(course, "title", locale),
        teacher=_teacher_name(db, course.teacher_id),
        teacherId=course.teacher_id,
        level=course.level,
        description=pick(course, "description", locale),
        language=catalog.language_name(course.language_slug, locale),
        minutes=course.minutes_per_lesson,
        enrolled=progress is not None,
        completed=completed,
        lessons=[
            CourseLessonOut(
                id=lesson.id,
                position=lesson.position,
                title=pick(lesson, "title", locale),
                minutes=lesson.minutes,
                # Progress is a high-water mark: lessons are watched in order.
                done=index < completed,
                assetId=lesson.media_asset_id,
            )
            for index, lesson in enumerate(lessons)
        ],
        quizId=quiz.id if quiz else None,
    )


@router.get("/courses/{course_id}", response_model=CourseDetail)
def get_course(
    course_id: str, db: DbSession, user: CurrentUser, locale: ReqLocale
) -> CourseDetail:
    return _course_detail(db, _published_course(db, course_id), user.id, locale)


@router.post("/courses/{course_id}/enroll", response_model=CourseDetail)
def enroll_in_course(
    course_id: str, db: DbSession, user: CurrentUser, locale: ReqLocale
) -> CourseDetail:
    """Start a course. Idempotent: enrolling twice keeps the existing progress.

    Enrolment is what unlocks playback of the course's recordings (see
    `media.get_playback`).
    """
    course = _published_course(db, course_id)
    if _progress(db, course.id, user.id) is None:
        db.add(CourseProgress(course_id=course.id, user_id=user.id, completed_lessons=0))
        db.commit()
    return _course_detail(db, course, user.id, locale)


@router.post("/courses/{course_id}/progress", response_model=CourseDetail)
def record_course_progress(
    course_id: str,
    body: CourseProgressIn,
    db: DbSession,
    user: CurrentUser,
    locale: ReqLocale,
) -> CourseDetail:
    course = _published_course(db, course_id)
    progress = _progress(db, course.id, user.id)
    if progress is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Enrol in the course first")

    # Clamp to the course length, and never move backwards: a replay of an
    # early lesson must not wipe later progress.
    progress.completed_lessons = max(
        progress.completed_lessons, min(body.completed, course.lesson_count)
    )
    db.commit()
    return _course_detail(db, course, user.id, locale)


# --------------------------------------------------------------------------
# Account settings
# --------------------------------------------------------------------------


def _settings(user) -> AccountSettings:
    return AccountSettings(
        name=user.name,
        email=user.email,
        timezone=user.timezone,
        locale=user.locale,
        avatar=user.photo or (user.teacher.photo if user.teacher else None),
        hasPassword=user.password_hash is not None,
        notifications=NotificationPrefs(**(user.notification_prefs or {})),
    )


@router.get("/settings", response_model=AccountSettings)
def get_settings(user: CurrentUser) -> AccountSettings:
    return _settings(user)


@router.patch("/settings", response_model=AccountSettings)
def update_settings(
    body: AccountSettingsIn, db: DbSession, user: CurrentUser
) -> AccountSettings:
    if body.timezone is not None:
        # Every lesson time the server renders goes through ZoneInfo(user.timezone),
        # so an invalid zone here would break every later request.
        try:
            ZoneInfo(body.timezone)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Unknown timezone") from exc
        user.timezone = body.timezone
    if body.name is not None:
        user.name = body.name.strip() or user.name
        if user.teacher is not None:
            user.teacher.name = user.name
    if body.locale is not None:
        user.locale = body.locale
    if body.notifications is not None:
        # Reassign rather than mutate: a plain JSON column does not track
        # in-place changes.
        user.notification_prefs = body.notifications.model_dump()
    db.commit()
    return _settings(user)


@router.delete("", status_code=204)
def delete_account(db: DbSession, user: CurrentUser) -> None:
    """Delete the caller's account (App Store rule 5.1.1(v)).

    The row stays so lessons, payouts and the ledger remain intact for the
    other party and for accounting, but personal data is erased at once (see
    `services/account_deletion.py` for the exact list). From now on every
    token is refused and the email and phone are free for a new sign-up.
    """
    from app.services.account_deletion import close_account

    close_account(db, user)
    db.commit()
