"""Teacher application and verification."""

from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, status

from app.api.deps import CurrentUser, DbSession, ReqLocale
from app.core.i18n import Locale
from app.models import MediaAsset, TeacherApplication
from app.schemas import (
    Application,
    ApplicationDoc,
    ApplicationLanguage,
    ApplicationStep,
    ApplicationSubmitted,
    ApplicationVideo,
    ApplicationVideoIn,
)

router = APIRouter(prefix="/me/application", tags=["teacher application"])

_STEPS: list[tuple[str, str]] = [
    ("Profil", "Profile"),
    ("Langues", "Languages"),
    ("Vidéo d'intro", "Intro video"),
    ("Vérification", "Verification"),
]

_GUIDANCE: list[tuple[str, str]] = [
    ("Filmez en paysage, visage bien éclairé.", "Film in landscape, with your face well lit."),
    ("Présentez-vous dans la langue que vous enseignez.",
     "Introduce yourself in the language you teach."),
    ("Expliquez votre méthode en 60 secondes.", "Explain your method in 60 seconds."),
    ("Évitez les bruits de fond et la musique.", "Avoid background noise and music."),
]

_BASINS: list[tuple[str, str]] = [
    ("Littoral — Douala", "Littoral — Douala"),
    ("Centre — Yaoundé", "Centre — Yaoundé"),
    ("Ouest — Bafoussam", "West — Bafoussam"),
]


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


@router.get("", response_model=Application)
def get_application(db: DbSession, user: CurrentUser, locale: ReqLocale) -> Application:
    row = _get_or_create(db, user.id)
    meta = row.intro_video_meta or {}

    return Application(
        steps=[
            ApplicationStep(
                label=_pair(step, locale),
                done=index + 1 < row.step,
                current=index + 1 == row.step,
            )
            for index, step in enumerate(_STEPS)
        ],
        video=ApplicationVideo(
            assetId=meta.get("assetId"),
            duration=meta.get("duration", ""),
            quality=meta.get("quality", ""),
            audio=meta.get("audio", ""),
            file=meta.get("file", ""),
            size=meta.get("size", ""),
        ),
        guidance=[_pair(g, locale) for g in _GUIDANCE],
        docs=[
            ApplicationDoc(
                id=d.get("id", ""),
                icon=d.get("icon", "description"),
                title=d.get("title", ""),
                hint=d.get("hint", ""),
                verified=bool(d.get("verified")),
            )
            for d in (row.documents or [])
        ],
        languages=[
            ApplicationLanguage(name=item.get("name", ""), level=item.get("level", ""))
            for item in (row.languages or [])
        ],
        basins=[_pair(b, locale) for b in _BASINS],
    )


@router.post("/submit", response_model=ApplicationSubmitted, status_code=status.HTTP_202_ACCEPTED)
def submit_application(db: DbSession, user: CurrentUser) -> ApplicationSubmitted:
    """Hand the application to the review queue.

    No Teacher row is created here: that happens on approval, so an unreviewed
    applicant can never appear in discovery.
    """
    row = _get_or_create(db, user.id)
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

    row = _get_or_create(db, user.id)
    if row.status not in {"draft", "rejected"}:
        raise HTTPException(status.HTTP_409_CONFLICT, "Application is already under review")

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
    # Step 3 is the video; finishing it moves the applicant to verification.
    row.step = max(row.step, 4)
    db.commit()
    return get_application(db, user, locale)
