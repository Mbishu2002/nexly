from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Every knob comes from the environment. See .env.example."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: Literal["local", "staging", "production"] = "local"
    debug: bool = True

    # Postgres. Neon in staging/production; docker-compose locally.
    database_url: str = "postgresql+psycopg://nexly:nexly@localhost:5432/nexly"

    # Redis backs Arq for transcoding, payout runs and reminder jobs.
    redis_url: str = "redis://localhost:6379/0"

    # Limits on auth, messaging, reports, uploads and checkout
    # (app/core/ratelimit.py). Counted in Redis when it is reachable.
    rate_limit_enabled: bool = True
    rate_limit_use_redis: bool = True

    secret_key: str = "dev-only-change-me"
    access_token_ttl_minutes: int = 60 * 24 * 7

    # The Expo app talks to this; the web app handles checkout.
    cors_origins: list[str] = Field(
        default_factory=lambda: [
            "http://localhost:8081",
            "http://localhost:5173",
            "http://localhost:5174",
        ]
    )

    # The website (web/), where accounts buy Passes. Fapshi sends payers back
    # to {web_base_url}/checkout/return after paying.
    web_base_url: str = "http://localhost:5173"

    # --- Fapshi (mobile money). Web only -- never called from the mobile app. ---
    fapshi_base_url: str = "https://sandbox.fapshi.com"
    fapshi_api_user: str = ""
    fapshi_api_key: str = ""
    # Fapshi POSTs payment status here; must be publicly reachable. Fapshi
    # sends the dashboard secret verbatim in the `x-wh-secret` header.
    fapshi_webhook_secret: str = ""
    # Payouts go through a separate Fapshi *payout service*: its own API
    # user and key, its own balance, and it cannot collect payments.
    fapshi_payout_api_user: str = ""
    fapshi_payout_api_key: str = ""
    # Fapshi's limits per payout, in XAF.
    payout_min_xaf: int = 100
    payout_max_xaf: int = 500_000
    # A newly added payout account cannot receive money for this long, and
    # the teacher is emailed when one is added: a stolen session cannot
    # quietly redirect earnings.
    payout_new_account_hold_hours: int = 48
    # Fernet key that encrypts payout phone numbers at rest. Empty derives
    # one from SECRET_KEY, which is fine until SECRET_KEY is rotated.
    payout_number_key: str = ""

    # --- Sign in with Google / Apple ---
    # These are AUDIENCE values: the OAuth client ids the ID tokens are minted
    # for. Verification fails closed when they are blank.
    google_client_id: str = ""
    # The app's bundle id and the website's Services ID, comma-separated.
    apple_client_id: str = ""

    # --- LiveKit (live classroom) ---
    livekit_url: str = "ws://localhost:7880"
    livekit_api_key: str = ""
    livekit_api_secret: str = ""

    # --- Cloudflare R2 (S3-compatible object storage) ---
    r2_account_id: str = ""
    r2_access_key_id: str = ""
    r2_secret_access_key: str = ""
    r2_bucket: str = "nexly-media"
    # Any S3-compatible endpoint overrides R2: OVH Object Storage
    # (https://s3.<region>.io.cloud.ovh.net), or MinIO on the VPS. With it
    # set, r2_account_id is not needed.
    s3_endpoint_url: str = ""
    s3_region: str = "auto"
    # Public CDN hostname in front of the bucket. Signed URLs are issued
    # against it so paid media cannot be shared as a plain link.
    r2_public_base_url: str = ""
    upload_url_ttl_seconds: int = 900
    playback_url_ttl_seconds: int = 3600
    max_upload_bytes: int = 512 * 1024 * 1024

    # --- Resend (transactional email) ---
    resend_api_key: str = ""
    email_from: str = "Nexly <no-reply@nexly.app>"

    # --- Firebase Cloud Messaging (push) ---
    # Path to the service-account JSON; the file itself is never committed.
    fcm_project_id: str = ""
    fcm_credentials_file: str = ""

    # --- PostHog (product analytics) ---
    posthog_api_key: str = ""
    posthog_host: str = "https://eu.i.posthog.com"

    # --- Moderation ---
    # A hosted classifier endpoint. Empty falls back to the local heuristic,
    # which catches the obvious cases and nothing subtle.
    moderation_api_url: str = ""
    moderation_api_key: str = ""
    moderation_block_threshold: float = 0.85
    moderation_flag_threshold: float = 0.50

    # --- Group sessions ---
    # The architecture plan caps MVP group size; above this is Phase 2.
    max_group_size: int = 6

    # --- Reminders ---
    booking_reminder_lead_minutes: int = 60

    # Platform take rate, applied when writing the ledger entry for a booking.
    platform_fee_bps: int = 1500  # 15.00%

    # How long a ledger entry is held before it becomes payable, covering the
    # refund window and any dispute.
    payout_hold_hours: int = 48

    # --- Video transcoding (self-hosted ffmpeg in the worker) ---
    ffmpeg_path: str = "ffmpeg"
    ffprobe_path: str = "ffprobe"
    # Upper bound for one encode; the Arq job timeout is set from it.
    transcode_timeout_seconds: int = 3600


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
