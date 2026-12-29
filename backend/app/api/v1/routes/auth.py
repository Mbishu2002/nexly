import hashlib
import logging
from datetime import UTC, datetime
from html import escape

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status

from app.api.deps import CurrentUser, DbSession, ReqLocale
from app.core.config import settings
from app.core.i18n import Locale
from app.core.ratelimit import limit, limit_body_field
from app.core.security import (
    create_access_token,
    hash_password,
    read_link,
    sign_link,
    verify_password,
)
from app.models import User
from app.schemas import ForgotIn, LoginIn, OAuthIn, PasswordIn, RegisterIn, ResetIn, TokenOut
from app.services import notify, oauth

log = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post(
    "/register",
    response_model=TokenOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(limit("register", 20, 3600))],
)
def register(body: RegisterIn, db: DbSession, locale: ReqLocale) -> TokenOut:
    existing = db.query(User).filter(User.email == body.email.lower(), User.deleted_at.is_(None)).one_or_none()
    if existing:
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered")

    user = User(
        email=body.email.lower(),
        name=body.name,
        password_hash=hash_password(body.password),
        locale=locale,
    )
    db.add(user)
    db.commit()
    return TokenOut(access_token=create_access_token(user.id))


@router.post(
    "/login",
    response_model=TokenOut,
    # Per address, and per account so one email cannot be guessed at from many.
    dependencies=[
        Depends(limit("login", 30, 60)),
        Depends(limit_body_field("login", "email", 10, 900)),
    ],
)
def login(body: LoginIn, db: DbSession) -> TokenOut:
    user = db.query(User).filter(User.email == body.email.lower(), User.deleted_at.is_(None)).one_or_none()

    # Same error for "no such user" and "wrong password" so the endpoint can't
    # be used to enumerate registered addresses.
    if (
        user is None
        or not user.password_hash
        or not verify_password(body.password, user.password_hash)
    ):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid credentials")

    return TokenOut(access_token=create_access_token(user.id))


def _upsert_oauth_user(
    db: DbSession, identity: oauth.OAuthIdentity, locale: Locale
) -> User:
    """Find or create the account behind a verified provider identity.

    Matching is on (provider, subject) first. The provider's subject is stable
    and unique; an email is not -- it can change, and Apple's Hide My Email
    issues a different relay address per app. Email is only used to *link* a
    provider to an existing password account, and only when the provider says
    it verified that address, so a provider cannot be used to take over an
    account by asserting someone else's email.
    """
    user = (
        db.query(User)
        .filter(
            User.oauth_provider == identity.provider,
            User.oauth_subject == identity.subject,
            User.deleted_at.is_(None),
        )
        .one_or_none()
    )
    if user:
        return user

    if identity.email and identity.email_verified:
        user = db.query(User).filter(User.email == identity.email.lower(), User.deleted_at.is_(None)).one_or_none()
        if user:
            user.oauth_provider = identity.provider
            user.oauth_subject = identity.subject
            # We never checked that whoever set this password owns the
            # address; the provider just did. Drop the password and its
            # sessions, or someone who signed up first with another
            # person's email would keep a way in. "Forgot password" sets a new one.
            if user.password_hash:
                user.password_hash = None
                user.password_changed_at = datetime.now(UTC)
            db.commit()
            return user

    # Apple's Hide My Email means we may have no usable address; synthesise a
    # stable placeholder so the unique constraint still holds.
    email = (identity.email or f"{identity.provider}-{identity.subject}@users.nexly.app").lower()

    # The address belongs to a live account, but the provider did not verify
    # it, so linking could hand that account to whoever controls the token.
    # Refuse instead of failing on the unique index.
    taken = db.query(User.id).filter(User.email == email, User.deleted_at.is_(None)).first()
    if taken:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "An account already uses this email. Sign in with your password first.",
        )

    user = User(
        email=email,
        name=identity.name or email.split("@")[0],
        password_hash=None,  # OAuth-only account: no password to verify.
        oauth_provider=identity.provider,
        oauth_subject=identity.subject,
        locale=locale,
    )
    db.add(user)
    db.commit()
    return user


@router.post("/google", response_model=TokenOut, dependencies=[Depends(limit("oauth", 30, 60))])
async def google_sign_in(body: OAuthIn, db: DbSession, locale: ReqLocale) -> TokenOut:
    try:
        identity = await oauth.verify_google(body.idToken)
    except oauth.OAuthError as exc:
        # Deliberately vague: the detail would help someone probe the verifier.
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Google sign-in failed") from exc

    user = _upsert_oauth_user(db, identity, locale)
    return TokenOut(access_token=create_access_token(user.id))


@router.post("/apple", response_model=TokenOut, dependencies=[Depends(limit("oauth", 30, 60))])
async def apple_sign_in(body: OAuthIn, db: DbSession, locale: ReqLocale) -> TokenOut:
    """Sign in with Apple.

    Required by App Review as soon as any other third-party login is offered,
    so this ships alongside Google rather than after it.
    """
    try:
        identity = await oauth.verify_apple(body.idToken, fallback_name=body.name)
    except oauth.OAuthError as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Apple sign-in failed") from exc

    user = _upsert_oauth_user(db, identity, locale)
    return TokenOut(access_token=create_access_token(user.id))


# --------------------------------------------------------------------------
# Passwords
# --------------------------------------------------------------------------

_RESET = "password_reset"
RESET_TTL_SECONDS = 30 * 60


def _fingerprint(user: User) -> str:
    """Changes whenever the password does, so a reset link works once."""
    return hashlib.sha256((user.password_hash or user.id).encode()).hexdigest()[:24]


def _set_password(db: DbSession, user: User, password: str) -> TokenOut:
    """Store it, end every other session, and return a fresh one."""
    user.password_hash = hash_password(password)
    user.password_changed_at = datetime.now(UTC)
    db.commit()
    return TokenOut(access_token=create_access_token(user.id))


async def _email_reset_link(to: str, name: str, locale: str, link: str) -> None:
    fr = locale == "fr"
    result = await notify.send_email(
        to=to,
        subject="Choisissez un nouveau mot de passe" if fr else "Choose a new password",
        html=(
            f"<p>{'Bonjour' if fr else 'Hi'} {escape(name)},</p>"
            + (
                f'<p><a href="{link}">Choisir un nouveau mot de passe</a>. '
                "Ce lien est valable 30 minutes et ne sert qu'une fois.</p>"
                "<p>Vous n'avez rien demandé ? Ignorez ce message, rien ne change.</p>"
                if fr
                else f'<p><a href="{link}">Choose a new password</a>. '
                "This link works once, for 30 minutes.</p>"
                "<p>Didn't ask for this? Ignore this email and nothing changes.</p>"
            )
        ),
    )
    if not result.ok:
        log.warning("password reset email not sent: %s", result.detail)
        if settings.env == "local":
            log.warning("local only, reset link: %s", link)


@router.post(
    "/forgot",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[
        Depends(limit("forgot", 10, 3600)),
        Depends(limit_body_field("forgot", "email", 3, 3600)),
    ],
)
def forgot_password(body: ForgotIn, db: DbSession, background: BackgroundTasks) -> None:
    """Email a link to choose a new password. The answer is the same whether
    or not the address has an account, so it cannot be used to find out."""
    user = (
        db.query(User)
        .filter(User.email == body.email.lower(), User.deleted_at.is_(None))
        .one_or_none()
    )
    if user is None or user.is_suspended:
        return
    token = sign_link(_RESET, {"uid": user.id, "fp": _fingerprint(user)}, RESET_TTL_SECONDS)
    # The token goes after `#`, which browsers never send to a server.
    link = f"{settings.web_base_url.rstrip('/')}/reset-password#{token}"
    background.add_task(_email_reset_link, user.email, user.name, user.locale, link)


@router.post(
    "/reset", response_model=TokenOut, dependencies=[Depends(limit("reset", 20, 3600))]
)
def reset_password(body: ResetIn, db: DbSession) -> TokenOut:
    claims = read_link(body.token, _RESET)
    user = db.get(User, claims.get("uid", "")) if claims else None
    if (
        user is None
        or user.deleted_at is not None
        or user.is_suspended
        or claims.get("fp") != _fingerprint(user)
    ):
        raise HTTPException(status.HTTP_410_GONE, "This link has expired")
    return _set_password(db, user, body.password)


@router.post(
    "/password",
    response_model=TokenOut,
    dependencies=[Depends(limit("password", 10, 900, by="user"))],
)
def change_password(body: PasswordIn, db: DbSession, user: CurrentUser) -> TokenOut:
    """Change it from the account page. Every other device is signed out."""
    if not user.password_hash:
        # Signed up with Google or Apple: the emailed link proves it is them.
        raise HTTPException(status.HTTP_409_CONFLICT, "Use the link sent by email")
    if not verify_password(body.current, user.password_hash):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Wrong current password")
    return _set_password(db, user, body.password)
