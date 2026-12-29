"""Things every account has, learner or teacher: a photo and notifications."""

from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, status

from app.api.deps import CurrentUser, DbSession, ReqLocale
from app.models import MediaAsset, Notification
from app.schemas import AvatarIn, AvatarOut, NotificationOut, NotificationTarget
from app.services import events, storage

router = APIRouter(prefix="/me", tags=["account"])

SHOWN = 60


@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(
    db: DbSession, user: CurrentUser, locale: ReqLocale
) -> list[NotificationOut]:
    """The latest ones, newest first."""
    rows = (
        db.query(Notification)
        .filter(Notification.user_id == user.id, Notification.kind.in_(events.KINDS))
        .order_by(Notification.created_at.desc())
        .limit(SHOWN)
        .all()
    )
    out = []
    for row in rows:
        shown = events.render(row, locale, user.timezone)
        at = row.created_at.astimezone(ZoneInfo(user.timezone))
        out.append(
            NotificationOut(
                id=row.id, icon=shown.icon, title=shown.title, body=shown.body,
                day=at.date().isoformat(), clock=at.strftime("%H:%M"), unread=row.read_at is None,
                target=NotificationTarget(kind=shown.target, id=shown.target_id),
            )
        )
    return out


@router.post("/notifications/read", status_code=status.HTTP_204_NO_CONTENT)
def mark_notifications_read(db: DbSession, user: CurrentUser) -> None:
    db.query(Notification).filter(
        Notification.user_id == user.id, Notification.read_at.is_(None)
    ).update({"read_at": datetime.now(UTC)}, synchronize_session=False)
    db.commit()


@router.put("/avatar", response_model=AvatarOut)
def set_avatar(body: AvatarIn, db: DbSession, user: CurrentUser) -> AvatarOut:
    """Use an uploaded photo. A teacher has one photo, shown everywhere."""
    asset = db.get(MediaAsset, body.assetId)
    if asset is None or asset.owner_id != user.id or asset.kind != "avatar":
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Photo not found")
    if asset.status not in {"uploaded", "processing", "ready"}:
        raise HTTPException(status.HTTP_409_CONFLICT, "Upload is not finished")
    _set(user, storage.REF + asset.storage_key)
    db.commit()
    return AvatarOut(avatar=user.photo)


@router.delete("/avatar", response_model=AvatarOut)
def remove_avatar(db: DbSession, user: CurrentUser) -> AvatarOut:
    _set(user, None)
    db.commit()
    return AvatarOut()


def _set(user: CurrentUser, ref: str | None) -> None:
    user.avatar_url = ref
    if user.teacher is not None:
        user.teacher.avatar_url = ref
