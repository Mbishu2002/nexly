from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.i18n import Locale, locale_header
from app.core.security import decode_access_token
from app.db.session import get_db
from app.models import Teacher, User

bearer = HTTPBearer(auto_error=False)

DbSession = Annotated[Session, Depends(get_db)]
ReqLocale = Annotated[Locale, Depends(locale_header)]


def user_for_token(db: Session, token: str | None) -> User | None:
    """The live account behind a login token. None when the token is bad, the
    account is gone, or its password has changed since the token was issued.
    A suspended account is still returned: callers decide what to say."""
    payload = decode_access_token(token) if token else None
    if not payload or not payload.get("sub"):
        return None
    user = db.get(User, payload["sub"])
    if user is None or user.deleted_at is not None:
        return None
    changed = user.password_changed_at
    if changed is not None and payload.get("iat", 0) < int(changed.timestamp()):
        return None
    return user


def current_user(
    db: DbSession,
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)] = None,
) -> User:
    if creds is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")

    user = user_for_token(db, creds.credentials)
    if user is None:
        # 401, not 403: the app treats it as "signed out" and clears the token.
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")
    if user.is_suspended:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Account suspended")
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def optional_user(
    db: DbSession,
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)] = None,
) -> User | None:
    """The caller if a valid token was sent, else None. For public routes
    that personalise when signed in (e.g. the "saved" teacher filter)."""
    if creds is None:
        return None
    user = user_for_token(db, creds.credentials)
    return None if user is None or user.is_suspended else user


OptionalUser = Annotated[User | None, Depends(optional_user)]


def current_teacher(db: DbSession, user: CurrentUser) -> Teacher:
    teacher = db.query(Teacher).filter(Teacher.user_id == user.id).one_or_none()
    if teacher is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not a teacher account")
    return teacher


CurrentTeacher = Annotated[Teacher, Depends(current_teacher)]
