"""Closing an account: what is erased and what is kept.

Keep this in step with the copy in the app (`settings.deleteBody` in
`frontend/lib/i18n/strings.ts`) and on the website
(`landing/src/components/DeletePage.astro`, `PrivacyPage.astro`).

**Erased at once:** name, photo, email, phone, notifications, password and social sign-in links,
preferences, learning goals, favourites, push tokens, saved payout numbers,
the teacher's notes about the learner, the name on published reviews, and a
teacher's public profile (photo, intro video, headline, about, credential).

**Kept, without the person's name:** the user row itself (so foreign keys
hold), lessons, payments, the ledger, payouts, reports and moderation flags.
They are needed for accounting, disputes and the safety of other users.
Messages stay in the other person's conversation, under the anonymous name.
"""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy.orm import Session

from app.models import (
    DeviceToken,
    FavoriteTeacher,
    LearnerNote,
    MediaAsset,
    Notification,
    Payout,
    PayoutAccount,
    Review,
    TeacherApplication,
    User,
)
from app.services import storage

# Shown wherever the person used to appear: lesson history, threads, reviews.
DELETED_NAME = "Deleted account"


def deleted_email(user_id: str) -> str:
    """A unique address that can never receive mail (RFC 2606 `.invalid`).

    The email column is indexed and must stay unique among live accounts; a
    per-row address also keeps the erased one free for a new sign-up.
    """
    return f"deleted-{user_id}@deleted.invalid"


def close_account(db: Session, user: User, now: datetime | None = None) -> None:
    """Soft-delete `user` and erase their personal data. Does not commit."""
    user.deleted_at = now or datetime.now(UTC)

    user.name = DELETED_NAME
    user.email = deleted_email(user.id)
    user.phone = None
    user.password_hash = None
    user.avatar_url = None
    user.oauth_provider = None
    user.oauth_subject = None
    user.notification_prefs = {}
    user.learning_languages = []
    user.goals = []
    # Credits are not refundable once the account is gone; the payments that
    # bought them stay on record.
    user.pass_credits = 0

    db.query(FavoriteTeacher).filter(FavoriteTeacher.user_id == user.id).delete()
    db.query(Notification).filter(Notification.user_id == user.id).delete()
    for photo in db.query(MediaAsset).filter(
        MediaAsset.owner_id == user.id, MediaAsset.kind == "avatar"
    ):
        storage.delete_object(photo.storage_key)
        db.delete(photo)
    db.query(DeviceToken).filter(DeviceToken.user_id == user.id).delete()
    # What teachers wrote about this learner is personal data about them.
    db.query(LearnerNote).filter(LearnerNote.student_id == user.id).delete()
    db.query(Review).filter(Review.author_id == user.id).update(
        {Review.author_name: DELETED_NAME}, synchronize_session=False
    )
    db.query(TeacherApplication).filter(TeacherApplication.user_id == user.id).delete()

    teacher = user.teacher
    if teacher is not None:
        teacher.is_published = False
        teacher.name = DELETED_NAME
        teacher.avatar_url = None
        teacher.intro_video_url = None
        teacher.headline_fr = teacher.headline_en = ""
        teacher.bio_fr = teacher.bio_en = ""
        teacher.credential_fr = teacher.credential_en = ""

        # Payout numbers go, except one a payout is still being sent to: the
        # money already set aside has to reach the teacher.
        in_flight = {
            a
            for (a,) in db.query(Payout.account_id).filter(
                Payout.teacher_id == teacher.id,
                Payout.status.in_(("requested", "processing")),
            )
        }
        for account in db.query(PayoutAccount).filter(PayoutAccount.teacher_id == teacher.id):
            if account.id not in in_flight:
                db.delete(account)
