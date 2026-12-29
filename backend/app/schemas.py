"""Response shapes.

These mirror `frontend/lib/api/types.ts` one-for-one. When you change a field
here, change it there -- the Expo app's `httpAdapter` deserializes straight
into those types, so a mismatch is a runtime bug the compiler cannot see.

Every user-facing string is already resolved to the request's locale. No
`{fr, en}` object ever crosses this boundary.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, EmailStr, Field


class ORMModel(BaseModel):
    model_config = {"from_attributes": True}


# --------------------------------------------------------------------------
# Auth
# --------------------------------------------------------------------------


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    name: str = Field(min_length=1, max_length=160)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class ForgotIn(BaseModel):
    email: EmailStr


class ResetIn(BaseModel):
    token: str
    password: str = Field(min_length=8, max_length=200)


class PasswordIn(BaseModel):
    current: str
    password: str = Field(min_length=8, max_length=200)


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


# --------------------------------------------------------------------------
# Marketplace
# --------------------------------------------------------------------------


class Skill(BaseModel):
    label: str
    level: str


class Availability(BaseModel):
    label: str
    value: str
    note: str
    icon: str


class Teacher(BaseModel):
    """Teacher as the MOBILE app sees them.

    Deliberately has no price field. The architecture plan (section 6) keeps
    all pricing and checkout on the web so the apps stay outside Apple's in-app
    purchase rules; a rate serialized here would show up in the UI and put the
    build at risk. Web pricing is served by `/v1/web/...` instead.
    """

    id: str
    name: str
    avatar: str | None = None
    headline: str
    city: str
    credential: str
    badge: str
    badgeIcon: str
    rating: float
    reviews: int
    skills: list[Skill]
    tags: list[str]
    availability: Availability
    trial: str
    sampleLabel: str
    # The introduction video, when the teacher has one.
    introVideo: str | None = None
    sampleIcon: str
    languages: list[str]
    bio: str = ""


class Review(BaseModel):
    id: str
    name: str
    rating: int
    text: str
    when: str


class DiscoveryFilter(BaseModel):
    id: str
    label: str


# --------------------------------------------------------------------------
# Learner
# --------------------------------------------------------------------------


class Student(BaseModel):
    name: str
    level: str
    streak: int
    minutesLearned: int
    lessonsTaken: int
    passCredits: int
    languages: list[str]
    # Also teaches: the clients offer the teacher space.
    isTeacher: bool = False
    avatar: str | None = None
    unreadNotifications: int = 0


class CourseOut(BaseModel):
    id: str
    title: str
    teacher: str
    level: str
    lessons: int
    completed: int
    minutes: int
    enrolled: bool = False
    cover: str | None = None
    language: str = ""


class Lesson(BaseModel):
    """Summary projection used by the upcoming-lessons list."""

    id: str
    teacher: str
    teacherId: str
    avatar: str | None = None
    topic: str
    date: str
    # ISO date in the learner's time zone.
    day: str
    time: str
    tz: str
    duration: int
    status: str
    statusLabel: str
    # "single" | "group"
    kind: str
    # The classroom is open now.
    joinable: bool


class LessonMaterial(BaseModel):
    id: str
    label: str
    meta: str
    icon: str
    # The file behind the row; opened through GET /v1/media/{id}.
    assetId: str | None = None


class LessonDetail(BaseModel):
    id: str
    topic: str
    cover: str | None = None
    teacher: str
    teacherId: str
    avatar: str | None = None
    teacherHeadline: str
    date: str
    day: str
    time: str
    endTime: str
    tz: str
    duration: int
    status: str
    statusLabel: str
    language: str
    level: str
    lessonType: str
    joinable: bool
    # "single" | "group"
    kind: str
    # The learner can still cancel or move it without losing the credit.
    changeable: bool
    countdown: str
    objectives: list[str]
    materials: list[LessonMaterial]
    teacherNote: str
    policy: str


class MoveLessonIn(BaseModel):
    """A new free slot, as returned by the teacher's availability."""

    date: str
    slot: str
    tz: str | None = Field(default=None, max_length=64)


class CancelledLesson(BaseModel):
    # Whether the Pass credit came back.
    refunded: bool


# --------------------------------------------------------------------------
# Messaging
# --------------------------------------------------------------------------


class MessageAttachment(BaseModel):
    assetId: str
    name: str
    contentType: str


class Message(BaseModel):
    # "me" | "them", resolved relative to the authenticated caller.
    from_: str = Field(serialization_alias="from")
    text: str
    time: str
    # ISO date and time of day, for the thread itself.
    day: str = ""
    clock: str = ""
    attachment: MessageAttachment | None = None

    model_config = {"populate_by_name": True}


class Thread(BaseModel):
    id: str
    teacherId: str
    name: str
    avatar: str | None = None
    preview: str
    time: str
    unread: int
    messages: list[Message]
    # The learner's id, and whether the viewer is the teacher in this one.
    studentId: str = ""
    asTeacher: bool = False
    # The other person's user id, for unblocking.
    personId: str = ""
    # Either side has blocked the other: nothing can be sent.
    blocked: bool = False
    blockedByMe: bool = False


class OpenThreadIn(BaseModel):
    teacherId: str = Field(max_length=80)


class SendMessageIn(BaseModel):
    # Empty text is fine when a file is attached; the route checks for one.
    text: str = Field(default="", max_length=4000)
    attachmentAssetId: str | None = None
    attachmentName: str | None = Field(default=None, max_length=255)


# --------------------------------------------------------------------------
# Booking & classroom
# --------------------------------------------------------------------------


class BookingIn(BaseModel):
    teacherId: str
    lessonTypeId: str
    day: str
    slot: str


class BookingOut(BaseModel):
    id: str
    confirmed: bool


class ClassroomToken(BaseModel):
    """What the client feeds to the LiveKit SDK."""

    url: str
    token: str
    room: str
    identity: str


# --------------------------------------------------------------------------
# Trust & safety
# --------------------------------------------------------------------------


class ReportIn(BaseModel):
    sessionId: str
    reason: str
    detail: str = ""


class ReportOut(BaseModel):
    ref: str
    status: str


# --------------------------------------------------------------------------
# Web-only: pricing and checkout (never called by the mobile app)
# --------------------------------------------------------------------------


class CheckoutIn(BaseModel):
    packageId: str
    phone: str = Field(description="Mobile money number, e.g. 6XXXXXXXX")


class CheckoutOut(BaseModel):
    paymentId: str
    paymentUrl: str
    status: str


class PackageOut(BaseModel):
    """A lesson package. Web only: the app never shows a price."""

    id: str
    credits: int
    amountXaf: int


class PaymentRow(BaseModel):
    """One purchase in the website's payment history."""

    id: str
    date: str
    credits: int
    amountXaf: int
    status: str  # "pending" | "successful" | "failed" | "expired"


class PaymentStatusOut(BaseModel):
    paymentId: str
    # Fapshi's status, lower-cased: created | pending | successful | failed | expired
    status: str
    credits: int
    amountXaf: int
    # The buyer's balance now, so the page can confirm what arrived.
    passCredits: int


# ==========================================================================
# Onboarding catalogue
# ==========================================================================


class Language(BaseModel):
    slug: str
    name: str
    region: str
    # "heritage" (a Cameroonian language) or "international" (French,
    # English, German: study, work and exams abroad).
    kind: str
    # Published teachers who teach it.
    tutors: int
    blurb: str
    icon: str
    popular: bool


class Motivation(BaseModel):
    id: str
    label: str


class Level(BaseModel):
    code: str
    label: str
    hint: str


class Onboarding(BaseModel):
    languages: list[Language]
    motivations: list[Motivation]
    levels: list[Level]


# ==========================================================================
# Booking
# ==========================================================================


class DaySlots(BaseModel):
    day: str
    date: str
    slots: list[str]
    # The zone `date` and `slots` are written in: the learner's own, or the
    # teacher's for signed-out visitors. Send it back when booking.
    tz: str


class LessonType(BaseModel):
    id: str
    label: str
    duration: int
    note: str


class CreateBookingIn(BaseModel):
    teacherId: str
    type: str
    date: str
    slot: str
    tz: str | None = Field(default=None, max_length=64)


class CreatedBooking(BaseModel):
    id: str


# ==========================================================================
# Teacher portal
# ==========================================================================


class TeacherProfile(BaseModel):
    # The public profile slug, used for the shareable booking link.
    id: str
    autoAccept: bool = True
    name: str
    firstName: str
    badge: str
    status: str
    rating: float
    reviews: int
    hoursThisMonth: int
    sessionsToday: int
    sessionsDone: int
    sessionsUpcoming: int
    learners: int
    avatar: str | None = None
    # Learners can find the page: approved, visible and filled in.
    listed: bool = True
    hidden: bool = False


class NextSession(BaseModel):
    id: str
    studentId: str
    inMinutes: int
    at: str
    latency: str
    student: str
    level: str
    topic: str
    progress: str
    # "single" | "group"
    kind: str
    joinable: bool


class AttachAssetIn(BaseModel):
    assetId: str


class ContentLesson(BaseModel):
    id: str
    position: int
    title: str
    minutes: int = 15
    assetId: str | None


class ContentCourse(BaseModel):
    id: str
    title: str
    description: str = ""
    level: str = "A1"
    minutes: int = 15
    published: bool
    # A catalogue slug, or empty.
    language: str = ""
    # Learners can enrol only in a published course; it cannot be deleted
    # once anyone has.
    enrolled: int = 0
    quizId: str | None = None
    lessons: list[ContentLesson]


class ContentQuestion(BaseModel):
    id: str
    prompt: str
    audioAssetId: str | None
    # The answer words, in A, B, C... order, and the key of the right one.
    options: list[str] = []
    correct: str = "A"


# --- Authoring. The teacher writes in one language; the text is stored in
# both the *_fr and *_en columns, so learners in either locale see it. ---


class CourseIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=2000)
    level: str = Field(default="A1", max_length=32)
    minutes: int = Field(default=15, ge=1, le=120, description="Typical minutes per lesson")
    language: str = Field(default="", max_length=32)


class CoursePatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    level: str | None = Field(default=None, max_length=32)
    minutes: int | None = Field(default=None, ge=1, le=120)
    language: str | None = Field(default=None, max_length=32)
    published: bool | None = None


class CourseLessonIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    minutes: int = Field(default=15, ge=1, le=180)


class CourseLessonPatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    minutes: int | None = Field(default=None, ge=1, le=180)


class QuizIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)


class QuizOptionIn(BaseModel):
    word: str = Field(min_length=1, max_length=80)
    tone: str = Field(default="", max_length=80, description="e.g. 'High tone', or blank")
    meaning: str = Field(default="", max_length=160)


class QuizQuestionIn(BaseModel):
    prompt: str = Field(min_length=1, max_length=200)
    instruction: str = Field(default="", max_length=300)
    # Keys are assigned in order: A, B, C, D.
    options: list[QuizOptionIn] = Field(min_length=2, max_length=4)
    correct: int = Field(ge=0, le=3, description="Index of the right option")
    explanation: str = Field(default="", max_length=600, description="Shown after answering")
    xp: int = Field(default=10, ge=1, le=50)


class ContentQuiz(BaseModel):
    id: str
    title: str
    questions: list[ContentQuestion]


class TeacherContent(BaseModel):
    """What a teacher can record: their course lessons and quiz clips."""

    courses: list[ContentCourse]
    quizzes: list[ContentQuiz]


class TeacherSettings(BaseModel):
    autoAccept: bool


class LessonMaterialIn(BaseModel):
    assetId: str
    label: str = Field(min_length=1, max_length=160)


class StatementLink(BaseModel):
    """A short-lived link to a PDF, openable without the bearer token."""

    url: str
    expiresIn: int


class SlotsIn(BaseModel):
    """Open slots on one day. Times are HH:MM in the teacher's timezone."""

    day: str
    times: list[str] = Field(min_length=1, max_length=24)
    # Also open them on the same weekday of this many following weeks.
    repeatWeeks: int = Field(default=0, ge=0, le=12)


class Slot(BaseModel):
    id: str
    # Set when a lesson occupies the slot; needed to accept or decline it.
    lessonId: str | None = None
    start: str
    end: str
    state: str  # "done" | "next" | "booked" | "open" | "blocked" | "pending"
    student: str | None = None
    studentMeta: str | None = None
    title: str
    note: str | None = None
    noteIcon: str | None = None
    statusLabel: str
    studentId: str | None = None
    # A group session, and how many of its seats are taken.
    group: bool = False
    seats: str | None = None


class WeekDay(BaseModel):
    day: str
    date: str
    today: bool
    # What that day holds: lessons (requests included) and times still open.
    lessons: int = 0
    open: int = 0


class LessonRequest(BaseModel):
    """A booking waiting for the teacher's yes or no."""

    id: str
    student: str
    studentId: str
    avatar: str | None = None
    topic: str
    day: str
    clock: str
    duration: int


class TaughtLanguage(BaseModel):
    slug: str
    name: str = ""
    # A key of catalog.FLUENCY.
    level: str


class TeacherEdit(BaseModel):
    """The teacher's own view of their public page."""

    id: str
    name: str
    avatar: str | None = None
    headline: str
    bio: str
    credential: str
    city: str
    languages: list[TaughtLanguage]
    introVideo: str | None = None
    hidden: bool
    # Learners can find the page right now.
    listed: bool


class TeacherEditIn(BaseModel):
    headline: str | None = Field(default=None, min_length=1, max_length=120)
    bio: str | None = Field(default=None, max_length=1500)
    credential: str | None = Field(default=None, max_length=160)
    city: str | None = Field(default=None, min_length=1, max_length=80)
    languages: list[TaughtLanguage] | None = Field(default=None, min_length=1, max_length=8)
    introVideoAssetId: str | None = Field(default=None, max_length=36)
    hidden: bool | None = None


class StatementMonth(BaseModel):
    month: str  # "2026-09"
    label: str
    total: int
    sessions: int


class LearnerAttachment(BaseModel):
    label: str
    duration: str


class Learner(BaseModel):
    id: str
    name: str
    avatar: str | None = None
    course: str
    status: str  # "active" | "pending" | "new" | "inactive"
    statusLabel: str
    progressLabel: str
    progress: float | None = None
    when: str
    whenIcon: str
    note: str | None = None
    noteKind: str | None = None
    attachment: LearnerAttachment | None = None


class RosterFilter(BaseModel):
    id: str
    label: str
    count: int


class Resource(BaseModel):
    id: str
    icon: str
    title: str
    hint: str


class LibraryMaterial(BaseModel):
    """A file in the teacher's library, ready to attach to any lesson."""

    assetId: str
    name: str
    icon: str
    meta: str  # human size, e.g. "1.2 MB"
    # How many of the teacher's lessons it is attached to.
    usedIn: int


# ==========================================================================
# Earnings & payouts
#
# A payout is money going OUT to a teacher, not a purchase, so unlike student
# checkout these legitimately live on a mobile route: nothing here offers the
# user anything to buy.
# ==========================================================================


class Wallet(BaseModel):
    available: int
    escrow: int
    # Attached to a payout Fapshi has not confirmed yet.
    inTransit: int = 0
    monthTotal: int
    sessionsCompleted: int
    nextAutoPayout: str
    monthLabel: str
    trend: str


class PayoutAccount(BaseModel):
    id: str
    initial: str
    name: str
    tag: str
    masked: str
    verified: bool
    isDefault: bool = False
    # ISO time a newly added account can first receive money; null when it
    # already can.
    availableFrom: str | None = None
    # Added before payouts were wired: only the last digits were kept.
    needsReAdd: bool = False


class PayoutAccountIn(BaseModel):
    provider: Literal["mtn_momo", "orange_money"]
    number: str = Field(min_length=8, max_length=24)
    label: str = Field(default="", max_length=80)


class RevenuePoint(BaseModel):
    label: str
    value: int


class RevenueSource(BaseModel):
    id: str
    label: str
    share: float
    amount: int


class Movement(BaseModel):
    id: str
    icon: str
    title: str
    meta: str
    amount: int
    state: str


class Earnings(BaseModel):
    wallet: Wallet
    accounts: list[PayoutAccount]
    weekly: list[RevenuePoint]
    sources: list[RevenueSource]
    movements: list[Movement]


class PayoutIn(BaseModel):
    accountId: str
    amount: int = Field(gt=0)


class PayoutOut(BaseModel):
    ref: str
    # The amount actually sent: whole sessions only, so it can be a little
    # under what was asked for.
    amount: int = 0
    status: str = "requested"


# ==========================================================================
# Teacher application
# ==========================================================================


class ApplicationStep(BaseModel):
    label: str
    done: bool
    current: bool


class ApplicationVideo(BaseModel):
    assetId: str | None = None
    duration: str
    quality: str
    audio: str
    file: str
    size: str


class ApplicationProfile(BaseModel):
    headline: str = ""
    bio: str = ""
    city: str = ""
    credential: str = ""
    avatar: str | None = None


class Application(BaseModel):
    # "draft" | "pending" | "approved" | "rejected"
    status: str
    # Why it was not approved, from the reviewer.
    note: str = ""
    steps: list[ApplicationStep]
    profile: ApplicationProfile
    languages: list[TaughtLanguage]
    video: ApplicationVideo
    charterAccepted: bool
    guidance: list[str]
    # What still has to be filled in before sending: "headline", "bio",
    # "city", "languages", "video", "charter".
    missing: list[str]
    minBioChars: int


class ApplicationIn(BaseModel):
    """Saves a draft: only sent fields change, and nothing has to be complete."""

    headline: str | None = Field(default=None, max_length=120)
    bio: str | None = Field(default=None, max_length=1500)
    city: str | None = Field(default=None, max_length=80)
    credential: str | None = Field(default=None, max_length=160)
    languages: list[TaughtLanguage] | None = Field(default=None, max_length=8)
    charter: bool | None = None


class ApplicationSubmitted(BaseModel):
    status: str = "pending"


# ==========================================================================
# Live classroom
# ==========================================================================


class VocabItem(BaseModel):
    word: str
    gloss: str


class SessionNote(BaseModel):
    from_: str = Field(serialization_alias="from")  # "teacher" | "me"
    author: str
    text: str

    model_config = {"populate_by_name": True}


class PhoneticGuide(BaseModel):
    target: str
    ipa: str
    hint: str


class ClassroomSession(BaseModel):
    id: str
    # The viewer's part in it: "teacher" | "student"
    role: str
    teacher: str
    student: str
    # 0 once it has started.
    startsInSeconds: int
    elapsedSeconds: int
    lengthSeconds: int
    latency: str
    boardTitle: str
    vocab: list[VocabItem]
    phoneticGuide: PhoneticGuide
    notes: list[SessionNote]


# ==========================================================================
# Post-session review
# ==========================================================================


class Highlight(BaseModel):
    id: str
    label: str


class SessionSummary(BaseModel):
    id: str
    teacher: str
    teacherId: str
    avatar: str | None = None
    credential: str
    duration: int
    subject: str
    when: str
    highlights: list[Highlight]
    remainingSessions: int


class SubmitReviewIn(BaseModel):
    sessionId: str
    rating: int = Field(ge=1, le=5)
    highlights: list[str] = Field(default_factory=list)
    comment: str = ""
    showProfile: bool = True


class CreatedReview(BaseModel):
    id: str


# ==========================================================================
# Quiz
# ==========================================================================


class QuizOption(BaseModel):
    key: str  # "A" | "B" | "C"
    word: str
    tone: str
    meaning: str


class QuizFact(BaseModel):
    title: str
    body: str


class ToneHint(BaseModel):
    high: str
    low: str


class QuizSpeaker(BaseModel):
    name: str
    credential: str


class Question(BaseModel):
    id: str
    prompt: str
    instruction: str
    speaker: QuizSpeaker
    toneHint: ToneHint
    clipLength: str
    # Pronunciation clip, played through GET /v1/media/{id}. None until recorded.
    audioAssetId: str | None = None
    options: list[QuizOption]
    correct: str
    xp: int
    successLabel: str
    successHint: str
    fact: QuizFact


class Quiz(BaseModel):
    id: str
    title: str
    hearts: int
    startingXp: int
    startIndex: int
    questions: list[Question]


class QuizResultIn(BaseModel):
    quizId: str
    xp: int = Field(ge=0)
    hearts: int = Field(ge=0)


class QuizResultOut(BaseModel):
    xp: int


# ==========================================================================
# Safety
# ==========================================================================


class ReportReason(BaseModel):
    id: str
    label: str
    detail: str


class ReportTarget(BaseModel):
    person: str
    avatar: str | None = None
    role: str
    # What it is about: the lesson's topic, or empty for a conversation.
    subject: str
    # ISO date of the lesson; empty for a conversation.
    when: str


class ReportContext(BaseModel):
    promise: str
    target: ReportTarget
    reasons: list[ReportReason]
    minDetailChars: int
    # Someone can be blocked along with the report.
    canBlock: bool


class SubmitReportIn(BaseModel):
    reason: str
    details: str = Field(default="", max_length=4000)
    block: bool = False


class SubmittedReport(BaseModel):
    ref: str


# ==========================================================================
# OAuth
# ==========================================================================


class OAuthIn(BaseModel):
    """Identity token from Google or Apple, verified server-side."""

    idToken: str
    # Apple returns the display name only on the very first authorization, so
    # the client forwards it once and we persist it.
    name: str | None = None


class ClassroomJoin(BaseModel):
    """LiveKit connection details plus the session state the UI opens with."""

    url: str
    token: str
    room: str
    identity: str
    session: ClassroomSession


# ==========================================================================
# Media
# ==========================================================================


class UploadRequest(BaseModel):
    kind: str = Field(description="lesson_intro | course_lesson | homework_audio | report_evidence")
    filename: str = Field(min_length=1, max_length=255)
    contentType: str
    sizeBytes: int = Field(gt=0)


class UploadTicket(BaseModel):
    assetId: str
    uploadUrl: str
    headers: dict[str, str]
    expiresIn: int


class MediaAssetOut(BaseModel):
    id: str
    kind: str
    status: str
    contentType: str
    sizeBytes: int
    durationSeconds: int


class PlaybackRendition(BaseModel):
    height: int
    url: str


class MediaPlayback(BaseModel):
    assetId: str
    # The best version to play: the highest rendition once a video is
    # encoded, the original before that (and for everything that is not video).
    url: str
    expiresIn: int
    # Every encoded rendition, highest first, for a data-saver choice.
    renditions: list[PlaybackRendition] = []
    posterUrl: str | None = None


# ==========================================================================
# Push registration
# ==========================================================================


class DeviceTokenIn(BaseModel):
    token: str = Field(min_length=8, max_length=512)
    platform: str = Field(pattern="^(ios|android|web)$")


# ==========================================================================
# Group sessions
# ==========================================================================


class GroupSessionOut(BaseModel):
    id: str
    topic: str
    teacher: str
    teacherId: str
    date: str
    time: str
    tz: str
    duration: int
    capacity: int
    booked: int
    seatsLeft: int
    joined: bool
    # Leaving now would give the credit back.
    refundable: bool = False
    avatar: str | None = None
    language: str = ""
    level: str = ""


class GroupSessionDetail(GroupSessionOut):
    description: str
    teacherHeadline: str
    # First names of the people coming.
    people: list[str]
    # The caller teaches it.
    mine: bool
    # The classroom is open, and the caller may go in.
    joinable: bool
    status: str


class GroupIn(BaseModel):
    topic: str = Field(min_length=3, max_length=120)
    description: str = Field(default="", max_length=1000)
    language: str = Field(max_length=32)
    level: str = Field(default="", max_length=16)
    # In the teacher's own time zone.
    day: str
    time: str
    duration: int = Field(default=60, ge=30, le=120)
    capacity: int = Field(default=6, ge=2)


class JoinGroupOut(BaseModel):
    id: str
    seatsLeft: int
    # On leaving: the credit came back (four hours or more before the start).
    refunded: bool = False


# ==========================================================================
# Recorded courses
# ==========================================================================


class CourseLessonOut(BaseModel):
    id: str
    position: int
    title: str
    minutes: int
    done: bool
    # Null until the teacher has uploaded the recording.
    assetId: str | None = None


class CourseDetail(BaseModel):
    language: str = ""
    id: str
    title: str
    teacher: str
    teacherId: str
    level: str
    description: str
    minutes: int
    enrolled: bool
    completed: int
    lessons: list[CourseLessonOut]
    # The tone drill attached to the course, if there is one.
    quizId: str | None = None


class CourseProgressIn(BaseModel):
    completed: int = Field(ge=0)


# ==========================================================================
# Account settings
# ==========================================================================


class NotificationPrefs(BaseModel):
    """Push categories. Booking confirmations are transactional email and are
    not opt-out, so they have no switch here."""

    messages: bool = True
    reminders: bool = True
    marketing: bool = False


class AccountSettings(BaseModel):
    name: str
    email: str
    timezone: str
    locale: str
    avatar: str | None = None
    # False for an account that has only ever used Google or Apple.
    hasPassword: bool
    notifications: NotificationPrefs


class AccountSettingsIn(BaseModel):
    """Partial update: every field is optional and only sent fields change."""

    name: str | None = Field(default=None, min_length=1, max_length=160)
    timezone: str | None = Field(default=None, max_length=64)
    locale: str | None = Field(default=None, pattern="^(fr|en)$")
    notifications: NotificationPrefs | None = None


# ==========================================================================
# Teacher: one learner
# ==========================================================================


class LearnerLessonRow(BaseModel):
    id: str
    topic: str
    date: str
    time: str
    status: str


class LearnerDetail(BaseModel):
    learner: Learner
    level: str
    lessonsCompleted: int
    lessonsUpcoming: int
    lessons: list[LearnerLessonRow]
    threadId: str | None = None


class LearnerNoteIn(BaseModel):
    body: str = Field(max_length=4000)
    kind: str = Field(default="text", pattern="^(text|goal|info)$")


# ==========================================================================
# Teacher application: intro video
# ==========================================================================


class ApplicationVideoIn(BaseModel):
    assetId: str


# ==========================================================================
# Onboarding choices and classroom notes
# ==========================================================================


class OnboardingIn(BaseModel):
    language: str = Field(min_length=1, max_length=64)
    goals: list[str] = Field(default_factory=list, max_length=10)
    level: str = Field(min_length=1, max_length=8)


class ClassroomNoteIn(BaseModel):
    text: str = Field(min_length=1, max_length=2000)


# ==========================================================================
# Notifications and blocked people
# ==========================================================================


class NotificationTarget(BaseModel):
    kind: str
    id: str


class NotificationOut(BaseModel):
    id: str
    icon: str
    title: str
    body: str
    # ISO date and time of day, in the reader's time zone.
    day: str
    clock: str
    unread: bool
    target: NotificationTarget


class BlockedPerson(BaseModel):
    id: str
    name: str
    avatar: str | None = None
    since: str


class AvatarIn(BaseModel):
    assetId: str = Field(max_length=36)


class AvatarOut(BaseModel):
    avatar: str | None = None
