"""Teacher application and verification."""

from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, status

from app import catalog
from app.api.deps import CurrentUser, DbSession, ReqLocale
from app.core.i18n import Locale
from app.models import MediaAsset, TeacherApplication
from app.schemas import (
    Application,
    ApplicationIn,
    ApplicationProfile,
    ApplicationStep,
    ApplicationSubmitted,
    ApplicationVideo,
    ApplicationVideoIn,
    TaughtLanguage,
)

router = APIRouter(prefix="/me/application", tags=["teacher application"])

_STEPS: list[tuple[str, str]] = [
    ("Profil", "Profile"),
    ("Langues", "Languages"),
    ("Vidéo d'intro", "Intro video"),
    ("Charte et envoi", "Charter and send"),
]

_GUIDANCE: list[tuple[str, str]] = [
    ("Filmez en paysage, visage bien éclairé.", "Film in landscape, with your face well lit."),
    ("Présentez-vous dans la langue que vous enseignez.",
     "Introduce yourself in the language you teach."),
    ("Expliquez votre méthode en 60 secondes.", "Explain your method in 60 seconds."),
    ("Évitez les bruits de fond et la musique.", "Avoid background noise and music."),
]

# Long enough to say who they are and how they teach.
MIN_BIO_CHARS = 80


def _pair(pair: tuple[str, str], locale: Locale) -> str:
    return pair[0] if locale == "fr" else pair[1]


def _get_or_create(db: DbSession, user_id: str) -> TeacherApplication:
    row = (
        db.query(TeacherApplication)
        .filter(TeacherApplication.user_id == user_id)
        .one_or_none()
    )
    if row is None:
        row = TeacherApplication(user_id=user_id, step=1, status="draft")
        db.add(row)
        db.commit()
    return row


def _missing(row: TeacherApplication) -> list[str]:
    profile = row.profile or {}
    checks = {
        "headline": bool(profile.get("headline")),
        "bio": len(profile.get("bio", "")) >= MIN_BIO_CHARS,
        "city": bool(profile.get("city")),
        "languages": bool(row.languages),
        "video": bool(row.intro_video_url),
        "charter": row.charter_accepted_at is not None,
    }
    return [name for name, ok in checks.items() if not ok]


# The fields each step asks for, in step order.
_STEP_FIELDS = ({"headline", "bio", "city"}, {"languages"}, {"video"}, {"charter"})


@router.get("", response_model=Application)
def get_application(db: DbSession, user: CurrentUser, locale: ReqLocale) -> Application:
    row = _get_or_create(db, user.id)
    meta, profile = row.intro_video_meta or {}, row.profile or {}
    missing = _missing(row)
    done = [not (fields & set(missing)) for fields in _STEP_FIELDS]
    current = next((i for i, ok in enumerate(done) if not ok), len(done) - 1)

    return Application(
        status=row.status,
        note=row.reviewer_note if row.status == "rejected" else "",
        steps=[
            ApplicationStep(label=_pair(step, locale), done=done[i], current=i == current)
            for i, step in enumerate(_STEPS)
        ],
        profile=ApplicationProfile(
            headline=profile.get("headline", ""),
            bio=profile.get("bio", ""),
            city=profile.get("city", ""),
            credential=profile.get("credential", ""),
            avatar=user.photo,
        ),
        languages=[
            TaughtLanguage(
                slug=x["slug"],
                name=catalog.language_name(x["slug"], locale),
                level=x.get("level", "fluent"),
            )
            for x in (row.languages or [])
            if x.get("slug")
        ],
        video=ApplicationVideo(
            assetId=meta.get("assetId"),
            duration=meta.get("duration", ""),
            quality=meta.get("quality", ""),
            audio=meta.get("audio", ""),
            file=meta.get("file", ""),
            size=meta.get("size", ""),
        ),
        charterAccepted=row.charter_accepted_at is not None,
        guidance=[_pair(g, locale) for g in _GUIDANCE],
        missing=missing,
        minBioChars=MIN_BIO_CHARS,
    )


def _open_draft(db: DbSession, user_id: str) -> TeacherApplication:
    row = _get_or_create(db, user_id)
    if row.status not in {"draft", "rejected"}:
        raise HTTPException(status.HTTP_409_CONFLICT, "Application is already under review")
    return row


@router.patch("", response_model=Application)
def save_application(
    body: ApplicationIn, db: DbSession, user: CurrentUser, locale: ReqLocale
) -> Application:
    row = _open_draft(db, user.id)
    sent = body.model_dump(exclude_none=True, include={"headline", "bio", "city", "credential"})
    if sent:
        # Reassign: JSON columns do not track in-place mutation.
        row.profile = {**(row.profile or {}), **{k: v.strip() for k, v in sent.items()}}
    if body.languages is not None:
        check_languages(body.languages)
        row.languages = [
            # `name` is what the admin dashboard lists.
            {"slug": x.slug, "level": x.level, "name": catalog.language_name(x.slug, "en")}
            for x in body.languages
        ]
    if body.charter is not None:
        row.charter_accepted_at = datetime.now(UTC) if body.charter else None
    db.commit()
    return get_application(db, user, locale)


def check_languages(languages: list[TaughtLanguage]) -> None:
    slugs = [x.slug for x in languages]
    if len(set(slugs)) != len(slugs) or not set(slugs) <= set(catalog.LANGUAGE_BY_SLUG):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Unknown language")
    if not {x.level for x in languages} <= set(catalog.FLUENCY):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Unknown level")


@router.post("/submit", response_model=ApplicationSubmitted, status_code=status.HTTP_202_ACCEPTED)
def submit_application(db: DbSession, user: CurrentUser) -> ApplicationSubmitted:
    """Hand the application to the review queue.

    No Teacher row is created here: that happens on approval, so an unreviewed
    applicant can never appear in discovery.
    """
    row = _open_draft(db, user.id)
    if _missing(row):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Finish every step before sending"
        )
    row.status = "pending"
    row.step = len(_STEPS)
    row.submitted_at = datetime.now(UTC)
    db.commit()
    return ApplicationSubmitted(status="pending")


def _human_size(n: int) -> str:
    return f"{n / 1_000_000:.1f} MB" if n >= 1_000_000 else f"{max(1, n // 1000)} KB"


@router.post("/video", response_model=Application)
def attach_intro_video(
    body: ApplicationVideoIn, db: DbSession, user: CurrentUser, locale: ReqLocale
) -> Application:
    """Point the application at an uploaded intro video.

    The upload itself goes through `/v1/media/uploads`; this only links the
    finished asset, and only one the applicant owns.
    """
    asset = db.get(MediaAsset, body.assetId)
    if asset is None or asset.owner_id != user.id or asset.kind != "lesson_intro":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Video not found")
    if asset.status not in {"uploaded", "processing", "ready"}:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Video is {asset.status}")

    row = _open_draft(db, user.id)

    seconds = asset.duration_seconds or 0
    row.intro_video_url = asset.id
    # Reassign: JSON columns do not track in-place mutation.
    row.intro_video_meta = {
        "assetId": asset.id,
        "file": asset.storage_key.rsplit("/", 1)[-1],
        "size": _human_size(asset.size_bytes),
        "duration": f"{seconds // 60}:{seconds % 60:02d}" if seconds else "",
        "quality": "",
        "audio": "",
    }
    db.commit()
    return get_application(db, user, locale)
