"""Direct-to-storage uploads and signed playback.

Three steps, so the server never touches the bytes:

    POST /v1/media/uploads      -> presigned PUT, plus an asset id
    (client PUTs straight to R2)
    POST /v1/media/{id}/complete -> we verify the object, then queue transcoding
    GET  /v1/media/{id}          -> short-lived signed playback URL
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_, select

from app.api.deps import CurrentUser, DbSession
from app.core.config import settings
from app.core.ratelimit import limit
from app.models import (
    ChatMessage,
    Course,
    CourseLesson,
    CourseProgress,
    DeviceToken,
    Lesson,
    LessonParticipant,
    MediaAsset,
)
from app.schemas import (
    DeviceTokenIn,
    MediaAssetOut,
    MediaPlayback,
    PlaybackRendition,
    UploadRequest,
    UploadTicket,
)
from app.services import storage
from app.services.storage import StorageNotConfigured

router = APIRouter(tags=["media"])

# Statuses whose bytes exist and may be used. "processing" counts: the
# original is in the bucket while the encoder works on it.
USABLE = frozenset({"uploaded", "processing", "ready"})


@router.post(
    "/media/uploads",
    response_model=UploadTicket,
    status_code=201,
    dependencies=[Depends(limit("upload", 60, 3600, by="user"))],
)
def request_upload(
    body: UploadRequest, db: DbSession, user: CurrentUser
) -> UploadTicket:
    try:
        storage.validate_upload(body.kind, body.contentType, body.sizeBytes)
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc

    # The uploader's filename never becomes the key: it is attacker-controlled
    # and would let one user overwrite another's object.
    key = storage.build_key(body.kind, user.id, body.filename)

    asset = MediaAsset(
        owner_id=user.id,
        kind=body.kind,
        storage_key=key,
        name=body.filename.strip()[:255],
        content_type=body.contentType,
        size_bytes=body.sizeBytes,
        status="pending",
    )
    db.add(asset)

    try:
        ticket = storage.presign_upload(
            key=key, content_type=body.contentType, size_bytes=body.sizeBytes
        )
    except StorageNotConfigured as exc:
        db.rollback()
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from exc

    db.commit()
    return UploadTicket(
        assetId=asset.id,
        uploadUrl=ticket.url,
        headers=ticket.headers,
        expiresIn=ticket.expires_in,
    )


@router.post("/media/{asset_id}/complete", response_model=MediaAssetOut)
async def complete_upload(
    asset_id: str, db: DbSession, user: CurrentUser
) -> MediaAssetOut:
    asset = db.get(MediaAsset, asset_id)
    if asset is None or asset.owner_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Asset not found")

    # The client saying "done" is a claim, not evidence. Check the object is
    # really there before anything downstream depends on it.
    head = storage.head_object(asset.storage_key)
    if head is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Upload not found in storage")

    asset.size_bytes = int(head.get("ContentLength", asset.size_bytes))
    asset.content_type = head.get("ContentType", asset.content_type)
    asset.status = "uploaded"
    db.commit()

    try:
        from app.worker import enqueue

        await enqueue("transcode_media", asset_id=asset.id)
    except Exception:
        # Redis being down should not lose the upload; the row stays
        # `uploaded` and can be re-queued.
        pass

    return _to_out(asset)


@router.get("/media/{asset_id}", response_model=MediaPlayback)
def get_playback(asset_id: str, db: DbSession, user: CurrentUser) -> MediaPlayback:
    asset = db.get(MediaAsset, asset_id)
    if asset is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Asset not found")

    if not _may_view(db, asset, user.id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not your asset")
    if asset.status not in USABLE:
        raise HTTPException(status.HTTP_409_CONFLICT, f"Asset is {asset.status}")

    try:
        renditions = [
            PlaybackRendition(height=r["height"], url=storage.presign_playback(r["key"]))
            for r in sorted(asset.renditions or [], key=lambda r: -r["height"])
        ]
        # While a video is still encoding, the original plays.
        url = renditions[0].url if renditions else storage.presign_playback(asset.storage_key)
        poster = storage.presign_playback(asset.thumbnail_key) if asset.thumbnail_key else None
    except StorageNotConfigured as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from exc

    return MediaPlayback(
        assetId=asset.id,
        url=url,
        expiresIn=settings.playback_url_ttl_seconds,
        renditions=renditions,
        posterUrl=poster,
    )


def _may_view(db: DbSession, asset: MediaAsset, user_id: str) -> bool:
    """Owner-only unless the asset is shared through something the viewer is
    part of. Each rule is narrow on purpose: refusing beats leaking."""
    if asset.owner_id == user_id:
        return True
    if asset.kind == "course_lesson":
        return _enrolled_in_course_using(db, asset.id, user_id)
    if asset.kind == "message_attachment":
        return _in_thread_with(db, asset.id, user_id)
    if asset.kind == "lesson_material":
        return _in_lesson_with_material(db, asset.id, user_id)
    if asset.kind == "quiz_audio":
        # Pronunciation clips for the tone drills: not paid content, and any
        # signed-in learner may open a quiz.
        return True
    return False


def _in_thread_with(db: DbSession, asset_id: str, user_id: str) -> bool:
    msg = db.query(ChatMessage).filter(ChatMessage.attachment_asset_id == asset_id).first()
    if msg is None:
        return False
    thread = msg.thread
    return thread.student_id == user_id or bool(thread.teacher and thread.teacher.user_id == user_id)


def _in_lesson_with_material(db: DbSession, asset_id: str, user_id: str) -> bool:
    """Materials live in `Lesson.materials` (JSON), so scan the viewer's own
    lessons rather than search every lesson for the id."""
    group_ids = select(LessonParticipant.lesson_id).where(
        LessonParticipant.user_id == user_id,
        LessonParticipant.state.in_(("booked", "attended")),
    )
    lessons = db.query(Lesson).filter(
        or_(Lesson.student_id == user_id, Lesson.id.in_(group_ids))
    )
    return any(
        m.get("asset_id") == asset_id for lesson in lessons for m in (lesson.materials or [])
    )


def _enrolled_in_course_using(db: DbSession, asset_id: str, user_id: str) -> bool:
    """Course recordings play for learners enrolled in a published course
    that uses them. Anything else stays owner-only: refusing is safer than
    leaking media that was never meant to be shared."""
    return (
        db.query(CourseLesson.id)
        .join(Course, Course.id == CourseLesson.course_id)
        .join(
            CourseProgress,
            (CourseProgress.course_id == Course.id) & (CourseProgress.user_id == user_id),
        )
        .filter(CourseLesson.media_asset_id == asset_id, Course.is_published.is_(True))
        .first()
        is not None
    )


def _to_out(asset: MediaAsset) -> MediaAssetOut:
    return MediaAssetOut(
        id=asset.id,
        kind=asset.kind,
        status=asset.status,
        contentType=asset.content_type,
        sizeBytes=asset.size_bytes,
        durationSeconds=asset.duration_seconds,
    )


# --------------------------------------------------------------------------
# Push registration
# --------------------------------------------------------------------------


@router.post("/me/devices", status_code=204)
def register_device(body: DeviceTokenIn, db: DbSession, user: CurrentUser) -> None:
    """Register (or re-home) an FCM token.

    A token can move between accounts when two people share a device, so an
    existing row is reassigned rather than duplicated -- otherwise the
    previous owner keeps receiving the new owner's notifications.
    """
    existing = (
        db.query(DeviceToken).filter(DeviceToken.token == body.token).one_or_none()
    )
    if existing:
        existing.user_id = user.id
        existing.platform = body.platform
        existing.is_active = True
    else:
        db.add(
            DeviceToken(user_id=user.id, token=body.token, platform=body.platform)
        )
    db.commit()


@router.delete("/me/devices/{token}", status_code=204)
def unregister_device(token: str, db: DbSession, user: CurrentUser) -> None:
    row = (
        db.query(DeviceToken)
        .filter(DeviceToken.token == token, DeviceToken.user_id == user.id)
        .one_or_none()
    )
    if row:
        row.is_active = False
        db.commit()
