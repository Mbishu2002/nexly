"""Google ID tokens from any configured client (web, iOS, Android) verify;
tokens issued to another client do not."""

import asyncio
import time

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from jose import jwk, jwt

from app.core.config import settings
from app.services import oauth

_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_PEM = _KEY.private_bytes(
    serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
).decode()
_PUBLIC = jwk.construct(
    _KEY.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    ).decode(),
    "RS256",
).to_dict()
_JWKS = {"keys": [{**_PUBLIC, "kid": "test-kid", "use": "sig", "alg": "RS256"}]}


def _token(aud: str) -> str:
    now = int(time.time())
    claims = {
        "iss": "https://accounts.google.com",
        "aud": aud,
        "sub": "g-123",
        "email": "a@example.com",
        "email_verified": True,
        "iat": now,
        "exp": now + 600,
    }
    return jwt.encode(claims, _PEM, algorithm="RS256", headers={"kid": "test-kid"})


@pytest.fixture(autouse=True)
def _keys(monkeypatch):
    async def fetch(_url):
        return _JWKS

    monkeypatch.setattr(oauth, "_fetch_jwks", fetch)
    monkeypatch.setattr(settings, "google_client_id", "web-id.apps, ios-id.apps , android-id.apps")


@pytest.mark.parametrize("aud", ["web-id.apps", "ios-id.apps", "android-id.apps"])
def test_each_configured_client_is_accepted(aud):
    identity = asyncio.run(oauth.verify_google(_token(aud)))
    assert identity.subject == "g-123"
    assert identity.email_verified is True


def test_other_client_is_rejected():
    with pytest.raises(oauth.OAuthError):
        asyncio.run(oauth.verify_google(_token("someone-elses-id.apps")))


def test_unconfigured_is_rejected(monkeypatch):
    monkeypatch.setattr(settings, "google_client_id", " , ")
    with pytest.raises(oauth.OAuthError):
        asyncio.run(oauth.verify_google(_token("web-id.apps")))
