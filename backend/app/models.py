"""SQLAlchemy models.

Localized content is stored as paired `*_fr` / `*_en` columns and collapsed to
one string per request by `app.core.i18n.pick`. That keeps translation a
storage concern instead of leaking `{fr, en}` objects into API responses --
the client contract promises plain strings.
"""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime, time
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    Time,
    UniqueConstraint,
)
from sqlalchemy import JSON, TypeDecorator, and_, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.hybrid import hybrid_property
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


class UtcDateTime(TypeDecorator):
    """A timestamp that always round-trips as aware UTC.

    Postgres returns aware datetimes from TIMESTAMPTZ; SQLite returns naive
    ones for the same mapping, and comparing the two raises TypeError. Rather
    than normalising at every call site -- and forgetting at one of them --
    the conversion lives in the column type, so a loaded value is aware
    everywhere, on every backend.
    """

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=UTC)
        return value.astimezone(UTC)

    def process_result_value(self, value: datetime | None, dialect) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=UTC)
        return value.astimezone(UTC)


# JSONB on Postgres (indexable, typed); plain JSON elsewhere so the test suite
# can run against SQLite without standing up a database.
JSONType = JSON().with_variant(JSONB(), "postgresql")

# Ids are stored as text rather than a native uuid column: portable, and the
# value is only ever generated and compared, never arithmetic.
IdType = String(36)


def _uuid() -> str:
    return str(uuid.uuid4())


def _now() -> datetime:
    return datetime.now(UTC)


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=_now)
    updated_at: Mapped[datetime] = mapped_column(
        UtcDateTime, default=_now, onupdate=_now
    )


# --------------------------------------------------------------------------
# Identity
# --------------------------------------------------------------------------


_ACTIVE = text("deleted_at IS NULL")


class User(Base, TimestampMixin):
    __tablename__ = "users"
    # Email and phone are unique among *live* accounts only: a soft-deleted
    # account keeps its row, and its address can be used to sign up again.
    __table_args__ = (
        Index("uq_users_email_active", "email", unique=True,
              postgresql_where=_ACTIVE, sqlite_where=_ACTIVE),
        Index("uq_users_phone_active", "phone", unique=True,
              postgresql_where=_ACTIVE, sqlite_where=_ACTIVE),
    )

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    email: Mapped[str] = mapped_column(String(320), index=True)
    phone: Mapped[str | None] = mapped_column(String(32), index=True)
    # Soft deletion: set when the person deletes their account. The row and
    # its history stay; the account can no longer sign in or be found.
    deleted_at: Mapped[datetime | None] = mapped_column(UtcDateTime, index=True)
    name: Mapped[str] = mapped_column(String(160))
    password_hash: Mapped[str | None] = mapped_column(String(255))
    # Tokens issued before this moment are refused (see api.deps.user_for_token).
    password_changed_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    # An https URL, or `r2:<key>` for an uploaded photo. Read it as `photo`.
    avatar_url: Mapped[str | None] = mapped_column(Text)

    # "google" | "apple" | None (email+password). Apple requires Sign in with
    # Apple to be offered whenever another third-party login is.
    oauth_provider: Mapped[str | None] = mapped_column(String(32))
    oauth_subject: Mapped[str | None] = mapped_column(String(255), index=True)

    is_teacher: Mapped[bool] = mapped_column(Boolean, default=False)
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    is_suspended: Mapped[bool] = mapped_column(Boolean, default=False)

    locale: Mapped[str] = mapped_column(String(2), default="fr")
    timezone: Mapped[str] = mapped_column(String(64), default="Africa/Douala")
    # Per-category push opt-ins, keyed by NOTIFICATION_CATEGORIES. A missing
    # key means "on": new categories default to enabled for existing users.
    notification_prefs: Mapped[dict] = mapped_column(JSONType, default=dict)

    # Chosen during onboarding: catalogue language slugs and motivation ids.
    learning_languages: Mapped[list] = mapped_column(JSONType, default=list)
    goals: Mapped[list] = mapped_column(JSONType, default=list)

    # Learner-side progress, surfaced on the Profile tab.
    level: Mapped[str] = mapped_column(String(8), default="A1")
    streak: Mapped[int] = mapped_column(Integer, default=0)
    minutes_learned: Mapped[int] = mapped_column(Integer, default=0)
    lessons_taken: Mapped[int] = mapped_column(Integer, default=0)
    # Lesson credits bought on the WEB. The app spends them; it never sells them.
    pass_credits: Mapped[int] = mapped_column(Integer, default=0)

    teacher: Mapped[Teacher | None] = relationship(back_populates="user", uselist=False)

    @property
    def photo(self) -> str | None:
        from app.services.storage import public_url

        return public_url(self.avatar_url)


# --------------------------------------------------------------------------
# Marketplace
# --------------------------------------------------------------------------


class Teacher(Base, TimestampMixin):
    __tablename__ = "teachers"

    # Human-readable slug ("henriette-mbassi") -- it is the public URL key.
    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)

    name: Mapped[str] = mapped_column(String(160))
    # Both hold an https URL or `r2:<key>`; read them as `photo` and `intro_video`.
    avatar_url: Mapped[str | None] = mapped_column(Text)
    intro_video_url: Mapped[str | None] = mapped_column(Text)
    city: Mapped[str] = mapped_column(String(80))

    headline_fr: Mapped[str] = mapped_column(Text)
    headline_en: Mapped[str] = mapped_column(Text)
    bio_fr: Mapped[str] = mapped_column(Text, default="", server_default="")
    bio_en: Mapped[str] = mapped_column(Text, default="", server_default="")
    credential_fr: Mapped[str] = mapped_column(Text, default="")
    credential_en: Mapped[str] = mapped_column(Text, default="")
    badge_fr: Mapped[str] = mapped_column(String(120), default="")
    badge_en: Mapped[str] = mapped_column(String(120), default="")
    badge_icon: Mapped[str] = mapped_column(String(64), default="verified")

    rating: Mapped[Decimal] = mapped_column(Numeric(3, 2), default=Decimal("0"))
    reviews_count: Mapped[int] = mapped_column(Integer, default=0)

    # Minor-unit-free XAF. NEVER serialized to the mobile client -- see
    # app/schemas/teacher.py and the architecture plan, section 6.
    rate_xaf: Mapped[int] = mapped_column(Integer, default=0)

    languages: Mapped[list] = mapped_column(JSONType, default=list)
    tags_fr: Mapped[list] = mapped_column(JSONType, default=list)
    tags_en: Mapped[list] = mapped_column(JSONType, default=list)
    skills: Mapped[list] = mapped_column(JSONType, default=list)

    is_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    # Nexly's switch: approved and in good standing.
    is_published: Mapped[bool] = mapped_column(Boolean, default=False)
    # The teacher's own switch: taking a break, not accepting new learners.
    is_hidden: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    # On: bookings are confirmed at once. Off: they arrive "pending" and the
    # teacher accepts or declines each one.
    auto_accept: Mapped[bool] = mapped_column(Boolean, default=True)

    user: Mapped[User] = relationship(back_populates="teacher")
    reviews: Mapped[list[Review]] = relationship(back_populates="teacher")
    slots: Mapped[list[AvailabilitySlot]] = relationship(back_populates="teacher")

    @hybrid_property
    def is_listed(self) -> bool:
        """Findable and bookable: approved, not on a break, and with enough of
        a profile to be worth showing."""
        return bool(self.is_published and not self.is_hidden and self.headline_fr and self.city)

    @is_listed.expression
    def is_listed(cls):
        return and_(
            cls.is_published.is_(True), cls.is_hidden.is_(False),
            cls.headline_fr != "", cls.city != "",
        )

    @property
    def photo(self) -> str | None:
        from app.services.storage import public_url

        return public_url(self.avatar_url)

    @property
    def intro_video(self) -> str | None:
        from app.services.storage import public_url

        return public_url(self.intro_video_url)


class Review(Base, TimestampMixin):
    __tablename__ = "reviews"

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    teacher_id: Mapped[str] = mapped_column(ForeignKey("teachers.id", ondelete="CASCADE"))
    author_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    author_name: Mapped[str] = mapped_column(String(160))
    rating: Mapped[int] = mapped_column(Integer)
    body: Mapped[str] = mapped_column(Text, default="")
    is_published: Mapped[bool] = mapped_column(Boolean, default=True)

    teacher: Mapped[Teacher] = relationship(back_populates="reviews")


class AvailabilitySlot(Base):
    __tablename__ = "availability_slots"
    __table_args__ = (UniqueConstraint("teacher_id", "day", "start_time"),)

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    teacher_id: Mapped[str] = mapped_column(ForeignKey("teachers.id", ondelete="CASCADE"))
    day: Mapped[date] = mapped_column(Date)
    start_time: Mapped[time] = mapped_column(Time)
    # "free" | "held" | "booked"
    state: Mapped[str] = mapped_column(String(16), default="free")

    teacher: Mapped[Teacher] = relationship(back_populates="slots")


# --------------------------------------------------------------------------
# Lessons
# --------------------------------------------------------------------------


class Lesson(Base, TimestampMixin):
    __tablename__ = "lessons"

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    teacher_id: Mapped[str] = mapped_column(ForeignKey("teachers.id", ondelete="RESTRICT"))
    student_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))

    topic_fr: Mapped[str] = mapped_column(Text)
    topic_en: Mapped[str] = mapped_column(Text)
    # What a group session is about, written by its teacher.
    description_fr: Mapped[str] = mapped_column(Text, default="", server_default="")
    description_en: Mapped[str] = mapped_column(Text, default="", server_default="")
    cover_url: Mapped[str | None] = mapped_column(Text)

    # Stored as an absolute UTC instant; rendered per the viewer's timezone.
    starts_at: Mapped[datetime] = mapped_column(UtcDateTime, index=True)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=50)

    # "confirmed" | "pending" | "completed" | "cancelled"
    status: Mapped[str] = mapped_column(String(16), default="confirmed")
    language_fr: Mapped[str] = mapped_column(String(80), default="")
    language_en: Mapped[str] = mapped_column(String(80), default="")
    level_fr: Mapped[str] = mapped_column(String(80), default="")
    level_en: Mapped[str] = mapped_column(String(80), default="")
    lesson_type_fr: Mapped[str] = mapped_column(String(80), default="")
    lesson_type_en: Mapped[str] = mapped_column(String(80), default="")

    objectives_fr: Mapped[list] = mapped_column(JSONType, default=list)
    objectives_en: Mapped[list] = mapped_column(JSONType, default=list)
    materials: Mapped[list] = mapped_column(JSONType, default=list)
    teacher_note_fr: Mapped[str] = mapped_column(Text, default="")
    teacher_note_en: Mapped[str] = mapped_column(Text, default="")

    # Group sessions: 1 means one-to-one and `student_id` is the learner.
    # Above 1, LessonParticipant rows hold the roster. The MVP caps this at 6.
    capacity: Mapped[int] = mapped_column(Integer, default=1)

    # LiveKit room name, minted on first join.
    room_name: Mapped[str | None] = mapped_column(String(120))
    # First arrival of each side in the live room, from signed LiveKit events.
    # A lesson only completes, and pays, when both are set.
    teacher_joined_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    learner_joined_at: Mapped[datetime | None] = mapped_column(UtcDateTime)

    teacher: Mapped[Teacher] = relationship()
    student: Mapped[User] = relationship()


class Course(Base, TimestampMixin):
    """Pre-recorded content. Phase 2, but modelled now so progress has a home."""

    __tablename__ = "courses"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    teacher_id: Mapped[str] = mapped_column(ForeignKey("teachers.id", ondelete="CASCADE"))
    title_fr: Mapped[str] = mapped_column(Text)
    title_en: Mapped[str] = mapped_column(Text)
    description_fr: Mapped[str] = mapped_column(Text, default="")
    description_en: Mapped[str] = mapped_column(Text, default="")
    cover_url: Mapped[str | None] = mapped_column(Text)
    level: Mapped[str] = mapped_column(String(32), default="A1")
    # A slug from catalog.LANGUAGES, or empty.
    language_slug: Mapped[str] = mapped_column(String(32), default="", server_default="")
    lesson_count: Mapped[int] = mapped_column(Integer, default=0)
    minutes_per_lesson: Mapped[int] = mapped_column(Integer, default=15)
    is_published: Mapped[bool] = mapped_column(Boolean, default=False)


class CourseLesson(Base, TimestampMixin):
    """One recorded lesson inside a course, in playback order."""

    __tablename__ = "course_lessons"
    __table_args__ = (UniqueConstraint("course_id", "position"),)

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    course_id: Mapped[str] = mapped_column(
        ForeignKey("courses.id", ondelete="CASCADE"), index=True
    )
    position: Mapped[int] = mapped_column(Integer)
    title_fr: Mapped[str] = mapped_column(Text)
    title_en: Mapped[str] = mapped_column(Text)
    minutes: Mapped[int] = mapped_column(Integer, default=15)
    media_asset_id: Mapped[str | None] = mapped_column(
        ForeignKey("media_assets.id", ondelete="SET NULL")
    )


class CourseProgress(Base):
    __tablename__ = "course_progress"
    __table_args__ = (UniqueConstraint("course_id", "user_id"),)

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    course_id: Mapped[str] = mapped_column(ForeignKey("courses.id", ondelete="CASCADE"))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    completed_lessons: Mapped[int] = mapped_column(Integer, default=0)


# --------------------------------------------------------------------------
# Messaging
# --------------------------------------------------------------------------


class Thread(Base, TimestampMixin):
    __tablename__ = "threads"
    __table_args__ = (UniqueConstraint("teacher_id", "student_id"),)

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    teacher_id: Mapped[str] = mapped_column(ForeignKey("teachers.id", ondelete="CASCADE"))
    student_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))

    teacher: Mapped[Teacher] = relationship()
    student: Mapped[User] = relationship()
    messages: Mapped[list[ChatMessage]] = relationship(
        back_populates="thread", order_by="ChatMessage.sent_at"
    )


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    thread_id: Mapped[str] = mapped_column(ForeignKey("threads.id", ondelete="CASCADE"))
    sender_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    # User-authored text is NOT translated -- it is stored as written.
    body: Mapped[str] = mapped_column(Text)
    sent_at: Mapped[datetime] = mapped_column(UtcDateTime, default=_now, index=True)
    read_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    # An optional file, uploaded through the media flow first.
    attachment_asset_id: Mapped[str | None] = mapped_column(
        ForeignKey("media_assets.id", ondelete="SET NULL"), index=True
    )
    attachment_name: Mapped[str | None] = mapped_column(String(255))

    thread: Mapped[Thread] = relationship(back_populates="messages")
    attachment: Mapped[MediaAsset | None] = relationship()


class FavoriteTeacher(Base):
    """A learner's saved teachers."""

    __tablename__ = "favorite_teachers"
    __table_args__ = (UniqueConstraint("user_id", "teacher_id"),)

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    teacher_id: Mapped[str] = mapped_column(ForeignKey("teachers.id", ondelete="CASCADE"))
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=_now)


# --------------------------------------------------------------------------
# Money: payments happen on the WEB only (architecture plan, section 6)
# --------------------------------------------------------------------------


class Payment(Base, TimestampMixin):
    """A student's mobile-money purchase, initiated on the web via Fapshi."""

    __tablename__ = "payments"

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))

    # Fapshi's identifier for the transaction; unique so webhook replays are
    # idempotent rather than double-crediting the account.
    provider: Mapped[str] = mapped_column(String(32), default="fapshi")
    provider_ref: Mapped[str] = mapped_column(String(120), unique=True, index=True)

    amount_xaf: Mapped[int] = mapped_column(Integer)
    credits: Mapped[int] = mapped_column(Integer, default=0)
    # "pending" | "successful" | "failed" | "expired"
    status: Mapped[str] = mapped_column(String(16), default="pending", index=True)
    raw_payload: Mapped[dict] = mapped_column(JSONType, default=dict)


class LedgerEntry(Base, TimestampMixin):
    """Double-sided record behind teacher payouts.

    Fapshi has no native marketplace split, so the platform fee and the
    teacher's share are recorded here and settled in batches.
    """

    __tablename__ = "ledger_entries"

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    lesson_id: Mapped[str | None] = mapped_column(ForeignKey("lessons.id", ondelete="SET NULL"))
    teacher_id: Mapped[str] = mapped_column(ForeignKey("teachers.id", ondelete="RESTRICT"))
    payment_id: Mapped[str | None] = mapped_column(ForeignKey("payments.id", ondelete="SET NULL"))

    gross_xaf: Mapped[int] = mapped_column(Integer)
    platform_fee_xaf: Mapped[int] = mapped_column(Integer)
    teacher_payable_xaf: Mapped[int] = mapped_column(Integer)

    # Held until the refund window closes or a dispute resolves.
    # "held" | "payable" | "paying" (attached to a payout in flight)
    # | "paid" | "reversed"
    state: Mapped[str] = mapped_column(String(16), default="held", index=True)
    payout_id: Mapped[str | None] = mapped_column(ForeignKey("payouts.id", ondelete="SET NULL"))


class Payout(Base, TimestampMixin):
    __tablename__ = "payouts"

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    teacher_id: Mapped[str] = mapped_column(ForeignKey("teachers.id", ondelete="RESTRICT"))
    amount_xaf: Mapped[int] = mapped_column(Integer)
    account_id: Mapped[str | None] = mapped_column(
        ForeignKey("payout_accounts.id", ondelete="SET NULL")
    )
    destination: Mapped[str] = mapped_column(String(64))  # "mtn_momo" | "orange_money"
    # Masked, for display. The real number is read from the account at send time.
    destination_number: Mapped[str] = mapped_column(String(32))
    # "requested" -> "processing" (sent, or being sent) -> "paid" | "failed"
    status: Mapped[str] = mapped_column(String(16), default="requested", index=True)
    # Fapshi's transId once the payout is accepted.
    provider_ref: Mapped[str | None] = mapped_column(String(120), index=True)
    # When the request to Fapshi went out. Fapshi has no idempotency key, so
    # a payout that is processing with no transId is looked up by this
    # payout's id (sent as `userId`) before anything is retried.
    sent_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    error: Mapped[str] = mapped_column(Text, default="")


# --------------------------------------------------------------------------
# Trust & safety
# --------------------------------------------------------------------------


class Report(Base, TimestampMixin):
    """Moderation queue. Apple expects action on reports within ~24h."""

    __tablename__ = "reports"

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    reporter_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    reported_user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    lesson_id: Mapped[str | None] = mapped_column(ForeignKey("lessons.id", ondelete="SET NULL"))
    # Set when the report was made from a conversation.
    thread_id: Mapped[str | None] = mapped_column(ForeignKey("threads.id", ondelete="SET NULL"))

    reason: Mapped[str] = mapped_column(String(64))
    detail: Mapped[str] = mapped_column(Text, default="")
    # "open" | "actioned" | "dismissed"
    status: Mapped[str] = mapped_column(String(16), default="open", index=True)
    resolved_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    resolved_by_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    resolution_note: Mapped[str] = mapped_column(Text, default="", server_default="")


class Block(Base, TimestampMixin):
    """User-level block/mute. Also an Apple requirement for stranger chat."""

    __tablename__ = "blocks"
    __table_args__ = (UniqueConstraint("blocker_id", "blocked_id"),)

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    blocker_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    blocked_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))


# --------------------------------------------------------------------------
# Teacher onboarding
# --------------------------------------------------------------------------


class TeacherApplication(Base, TimestampMixin):
    """A person applying to teach. Separate from Teacher: an application can
    be rejected, and a Teacher row should only exist once it is approved."""

    __tablename__ = "teacher_applications"

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)

    # 1..4, matching the stepper in the app.
    step: Mapped[int] = mapped_column(Integer, default=1)
    # {headline, bio, city, credential}: copied to the Teacher row on approval.
    profile: Mapped[dict] = mapped_column(JSONType, default=dict, server_default=text("'{}'"))
    # When the applicant accepted the teacher charter.
    charter_accepted_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    # "draft" | "pending" | "approved" | "rejected"
    status: Mapped[str] = mapped_column(String(16), default="draft", index=True)

    intro_video_url: Mapped[str | None] = mapped_column(Text)
    intro_video_meta: Mapped[dict] = mapped_column(JSONType, default=dict)
    documents: Mapped[list] = mapped_column(JSONType, default=list)
    languages: Mapped[list] = mapped_column(JSONType, default=list)
    basins: Mapped[list] = mapped_column(JSONType, default=list)

    submitted_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    reviewed_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    reviewer_note: Mapped[str] = mapped_column(Text, default="")


class PayoutAccount(Base, TimestampMixin):
    """A teacher's mobile-money destination."""

    __tablename__ = "payout_accounts"

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    teacher_id: Mapped[str] = mapped_column(ForeignKey("teachers.id", ondelete="CASCADE"))
    provider: Mapped[str] = mapped_column(String(32))  # "mtn_momo" | "orange_money"
    label: Mapped[str] = mapped_column(String(80))
    # Shown in the app. Never enough to send money to.
    masked_number: Mapped[str] = mapped_column(String(32))
    # The full number, Fernet-encrypted (app.services.payouts). Fapshi has no
    # stored beneficiaries, so every payout needs it. Null on accounts added
    # before payouts were wired: those must be re-added.
    number_encrypted: Mapped[str | None] = mapped_column(Text)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)


# --------------------------------------------------------------------------
# Live session artefacts
# --------------------------------------------------------------------------


class LessonNote(Base):
    """Shared notes written during a session, by either participant."""

    __tablename__ = "lesson_notes"

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    lesson_id: Mapped[str] = mapped_column(ForeignKey("lessons.id", ondelete="CASCADE"))
    author_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=_now)

    author: Mapped[User] = relationship()


class LessonBoard(Base, TimestampMixin):
    """The vocabulary board and phonetic guide for one lesson."""

    __tablename__ = "lesson_boards"

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    lesson_id: Mapped[str] = mapped_column(
        ForeignKey("lessons.id", ondelete="CASCADE"), unique=True
    )
    title_fr: Mapped[str] = mapped_column(Text, default="")
    title_en: Mapped[str] = mapped_column(Text, default="")
    vocab: Mapped[list] = mapped_column(JSONType, default=list)
    phonetic_guide: Mapped[dict] = mapped_column(JSONType, default=dict)


class SessionReview(Base, TimestampMixin):
    """A learner's post-session rating. Feeds Review once published."""

    __tablename__ = "session_reviews"
    # Per learner, not per lesson: everyone in a group session has their say.
    __table_args__ = (UniqueConstraint("lesson_id", "author_id", name="uq_session_reviews_lesson_author"),)

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    lesson_id: Mapped[str] = mapped_column(ForeignKey("lessons.id", ondelete="CASCADE"))
    author_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    rating: Mapped[int] = mapped_column(Integer)
    highlights: Mapped[list] = mapped_column(JSONType, default=list)
    comment: Mapped[str] = mapped_column(Text, default="")
    show_profile: Mapped[bool] = mapped_column(Boolean, default=True)


# --------------------------------------------------------------------------
# Quizzes (drills attached to courses)
# --------------------------------------------------------------------------


class Quiz(Base, TimestampMixin):
    __tablename__ = "quizzes"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    course_id: Mapped[str | None] = mapped_column(ForeignKey("courses.id", ondelete="SET NULL"))
    title_fr: Mapped[str] = mapped_column(Text)
    title_en: Mapped[str] = mapped_column(Text)
    hearts: Mapped[int] = mapped_column(Integer, default=3)
    # Whole questions are stored as JSONB: they are authored content, read as a
    # unit and never queried field-by-field, so separate rows would buy nothing.
    questions: Mapped[list] = mapped_column(JSONType, default=list)


class QuizAttempt(Base):
    __tablename__ = "quiz_attempts"

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    quiz_id: Mapped[str] = mapped_column(ForeignKey("quizzes.id", ondelete="CASCADE"))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    xp: Mapped[int] = mapped_column(Integer, default=0)
    hearts_left: Mapped[int] = mapped_column(Integer, default=0)
    # How far the learner got, so a deep link can resume mid-drill.
    last_index: Mapped[int] = mapped_column(Integer, default=0)
    completed_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=_now)


class LearnerNote(Base, TimestampMixin):
    """A teacher's note about a learner, shown on the roster."""

    __tablename__ = "learner_notes"

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    teacher_id: Mapped[str] = mapped_column(ForeignKey("teachers.id", ondelete="CASCADE"))
    student_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    body: Mapped[str] = mapped_column(Text, default="")
    kind: Mapped[str] = mapped_column(String(16), default="text")  # text|audio|goal|info
    attachment: Mapped[dict] = mapped_column(JSONType, default=dict)


# --------------------------------------------------------------------------
# Group sessions
# --------------------------------------------------------------------------


class LessonParticipant(Base, TimestampMixin):
    """A learner in a group session.

    One-to-one lessons keep using `Lesson.student_id`; a group lesson has rows
    here instead. Capacity is enforced in the booking route against
    `Lesson.capacity`, which the MVP caps at six per the architecture plan.
    """

    __tablename__ = "lesson_participants"
    __table_args__ = (UniqueConstraint("lesson_id", "user_id"),)

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    lesson_id: Mapped[str] = mapped_column(ForeignKey("lessons.id", ondelete="CASCADE"))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    # "booked" | "attended" | "no_show" | "cancelled"
    state: Mapped[str] = mapped_column(String(16), default="booked")


# --------------------------------------------------------------------------
# Media
# --------------------------------------------------------------------------


class MediaAsset(Base, TimestampMixin):
    """A file in R2, plus whatever the transcoder has made of it.

    The row is created when an upload is *requested*, before any bytes exist,
    so an abandoned upload is visible rather than invisible.
    """

    __tablename__ = "media_assets"

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))

    # "lesson_intro" | "course_lesson" | "homework_audio" | "report_evidence"
    # | "message_attachment" | "lesson_material" | "quiz_audio" | "avatar"
    kind: Mapped[str] = mapped_column(String(32), index=True)
    # Key in the bucket. Never a public URL: paid media is served signed.
    storage_key: Mapped[str] = mapped_column(String(512), unique=True)
    # The uploader's filename, shown in the teacher's material library. Display
    # only: never part of the key (see storage.build_key).
    name: Mapped[str] = mapped_column(String(255), default="", server_default="")
    content_type: Mapped[str] = mapped_column(String(128), default="")
    size_bytes: Mapped[int] = mapped_column(Integer, default=0)

    # "pending" | "uploaded" | "processing" | "ready" | "failed" | "rejected"
    status: Mapped[str] = mapped_column(String(16), default="pending", index=True)
    duration_seconds: Mapped[int] = mapped_column(Integer, default=0)
    # MP4 renditions written by the transcoder: [{height, bitrate, key}, ...]
    renditions: Mapped[list] = mapped_column(JSONType, default=list)
    thumbnail_key: Mapped[str | None] = mapped_column(String(512))
    error: Mapped[str] = mapped_column(Text, default="")


# --------------------------------------------------------------------------
# Notifications
# --------------------------------------------------------------------------


class Notification(Base):
    """One line of someone's notification list.

    Only the kind and its facts are stored; the sentence is written when it is
    read, in the reader's current language and time zone (services/events.py).
    The row is also the outbox: the worker sends the push or email for rows
    with no `delivered_at`, so a request never waits on either.
    """

    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(48))
    data: Mapped[dict] = mapped_column(JSONType, default=dict)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=_now, index=True)
    read_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    delivered_at: Mapped[datetime | None] = mapped_column(UtcDateTime, index=True)

    user: Mapped[User] = relationship()


class DeviceToken(Base, TimestampMixin):
    """An FCM registration token for one install of the app."""

    __tablename__ = "device_tokens"

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    token: Mapped[str] = mapped_column(String(512), unique=True, index=True)
    platform: Mapped[str] = mapped_column(String(16))  # "ios" | "android" | "web"
    # FCM tells us when a token dies; keep the row but stop sending to it.
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    last_seen_at: Mapped[datetime] = mapped_column(UtcDateTime, default=_now)


class NotificationLog(Base):
    """One row per delivery attempt.

    Exists so a reminder is sent once: the worker checks for a row with the
    same (user, kind, dedupe_key) before sending, which makes a re-run of a
    cron job harmless.
    """

    __tablename__ = "notification_log"
    __table_args__ = (UniqueConstraint("user_id", "kind", "dedupe_key"),)

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(String(48), index=True)
    dedupe_key: Mapped[str] = mapped_column(String(128))
    channel: Mapped[str] = mapped_column(String(16))  # "push" | "email"
    status: Mapped[str] = mapped_column(String(16), default="sent")
    detail: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=_now, index=True)


# --------------------------------------------------------------------------
# Automated moderation
# --------------------------------------------------------------------------


class ModerationFlag(Base, TimestampMixin):
    """Something a classifier objected to.

    Separate from `Report`, which is a human complaint. Both feed the same
    admin queue, but only this one can be created without a person.
    """

    __tablename__ = "moderation_flags"

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    # "message" | "media" | "profile"
    subject_type: Mapped[str] = mapped_column(String(32), index=True)
    subject_id: Mapped[str] = mapped_column(String(64), index=True)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))

    category: Mapped[str] = mapped_column(String(48))  # harassment, sexual, ...
    score: Mapped[float] = mapped_column(Numeric(4, 3), default=0)
    source: Mapped[str] = mapped_column(String(32), default="heuristic")
    # "open" | "actioned" | "dismissed"
    status: Mapped[str] = mapped_column(String(16), default="open", index=True)
    detail: Mapped[str] = mapped_column(Text, default="")
    resolved_at: Mapped[datetime | None] = mapped_column(UtcDateTime)
    resolved_by_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    resolution_note: Mapped[str] = mapped_column(Text, default="", server_default="")


class AdminAction(Base):
    """The audit trail: one row per thing an admin did, never edited.

    `actor_name` is copied at the time so the trail still reads after the
    admin's account is closed (their id is then set to NULL).
    """

    __tablename__ = "admin_actions"

    id: Mapped[str] = mapped_column(IdType, primary_key=True, default=_uuid)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=_now, index=True)
    actor_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    actor_name: Mapped[str] = mapped_column(String(160))
    # "queue.actioned", "user.suspended", "application.approved", ...
    action: Mapped[str] = mapped_column(String(48), index=True)
    # "report" | "flag" | "user" | "application" | "payout" | "payment" | "batch"
    target_type: Mapped[str] = mapped_column(String(24))
    target_id: Mapped[str] = mapped_column(String(80), index=True)
    note: Mapped[str] = mapped_column(Text, default="")
