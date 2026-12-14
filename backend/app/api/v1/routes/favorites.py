"""A learner's saved teachers."""

from fastapi import APIRouter, HTTPException, status

from app.api.deps import CurrentUser, DbSession
from app.models import FavoriteTeacher, Teacher

router = APIRouter(prefix="/me/favorites", tags=["learner"])


@router.get("", response_model=list[str])
def list_favorites(db: DbSession, user: CurrentUser) -> list[str]:
    """Teacher ids, most recently saved first."""
    rows = (
        db.query(FavoriteTeacher)
        .filter(FavoriteTeacher.user_id == user.id)
        .order_by(FavoriteTeacher.created_at.desc())
        .all()
    )
    return [r.teacher_id for r in rows]


@router.put("/{teacher_id}", status_code=status.HTTP_204_NO_CONTENT)
def save_favorite(teacher_id: str, db: DbSession, user: CurrentUser) -> None:
    teacher = db.get(Teacher, teacher_id)
    if teacher is None or not teacher.is_published:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Teacher not found")
    exists = (
        db.query(FavoriteTeacher.id)
        .filter(FavoriteTeacher.user_id == user.id, FavoriteTeacher.teacher_id == teacher_id)
        .first()
    )
    if not exists:
        db.add(FavoriteTeacher(user_id=user.id, teacher_id=teacher_id))
        db.commit()


@router.delete("/{teacher_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_favorite(teacher_id: str, db: DbSession, user: CurrentUser) -> None:
    db.query(FavoriteTeacher).filter(
        FavoriteTeacher.user_id == user.id, FavoriteTeacher.teacher_id == teacher_id
    ).delete()
    db.commit()
