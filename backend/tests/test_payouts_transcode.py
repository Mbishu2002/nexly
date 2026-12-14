"""Fapshi payouts and ffmpeg transcoding."""

from __future__ import annotations

import shutil
import subprocess
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from app.core.config import settings
from app.models import LedgerEntry, MediaAsset, Payout, PayoutAccount
from app.services import fapshi, notify, payouts, storage

EN = {"Accept-Language": "en"}


# --------------------------------------------------------------------------
# Fixtures
# --------------------------------------------------------------------------


@pytest.fixture(name="worker_db")
def worker_db_fixture(engine, monkeypatch):
    from sqlalchemy.orm import sessionmaker

    import app.worker as worker

    TestSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    monkeypatch.setattr(worker, "SessionLocal", TestSession)
    return TestSession


@pytest.fixture(name="queued")
def queued_fixture(monkeypatch):
    """Capture jobs instead of sending them to Redis."""
    import app.worker as worker

    jobs: list[tuple[str, dict]] = []

    async def fake_enqueue(job, **kwargs):
        jobs.append((job, kwargs))

    monkeypatch.setattr(worker, "enqueue", fake_enqueue)
    return jobs


@pytest.fixture(name="emails")
def emails_fixture(monkeypatch):
    sent: list[dict] = []

    async def fake_send_email(**kwargs):
        sent.append(kwargs)
        return notify.SendResult(ok=True)

    monkeypatch.setattr(notify, "send_email", fake_send_email)
    return sent


class FakeFapshi:
    """Stands in for Fapshi's payout service."""

    def __init__(self):
        self.sent: list[dict] = []
        self.status = "PENDING"
        self.reject = False
        self.explode = False
        self.known: dict[str, list[dict]] = {}

    async def initiate_payout(self, **kwargs):
        if self.reject:
            raise fapshi.FapshiRejected("Insufficient payout balance")
        self.sent.append(kwargs)
        trans = {"transId": f"tx-{len(self.sent)}"}
        self.known[kwargs["user_id"]] = [trans]
        if self.explode:
            raise TimeoutError("read timeout")
        return {**trans, "message": "Accepted"}

    async def payout_status(self, trans_id):
        return {"transId": trans_id, "status": self.status, "reason": "Number not registered"}

    async def transactions_for_user(self, user_id):
        return self.known.get(user_id, [])


@pytest.fixture(name="fake_fapshi")
def fake_fapshi_fixture(monkeypatch):
    fake = FakeFapshi()
    monkeypatch.setattr(settings, "fapshi_payout_api_user", "payout-user")
    monkeypatch.setattr(settings, "fapshi_payout_api_key", "payout-key")
    monkeypatch.setattr(fapshi, "initiate_payout", fake.initiate_payout)
    monkeypatch.setattr(fapshi, "payout_status", fake.payout_status)
    monkeypatch.setattr(fapshi, "transactions_for_user", fake.transactions_for_user)

    async def no_push(*a, **k):
        return notify.SendResult(ok=False, skipped=True)

    monkeypatch.setattr(notify, "send_push", no_push)
    return fake


def _request(client, as_teacher, amount=5525, account="acct-1"):
    return client.post(
        "/v1/me/teacher/payouts",
        json={"accountId": account, "amount": amount},
        headers={**as_teacher, **EN},
    )


# --------------------------------------------------------------------------
# Numbers and accounts
# --------------------------------------------------------------------------


@pytest.mark.parametrize(
    "raw",
    ["671234567", "6 71 23 45 67", "+237 671 234 567", "00237671234567", "237-671-234-567"],
)
def test_numbers_normalise(raw):
    assert payouts.normalize_number(raw) == "671234567"


@pytest.mark.parametrize("raw", ["", "71234567", "571234567", "+33 6 12 34 56 78", "6712345678"])
def test_bad_numbers_are_refused(raw):
    with pytest.raises(ValueError):
        payouts.normalize_number(raw)


def test_number_is_encrypted_at_rest():
    token = payouts.encrypt_number("671234567")
    assert "671234567" not in token
    assert payouts.decrypt_number(token) == "671234567"
    assert payouts.decrypt_number("not-a-token") is None


def test_add_account_holds_it_and_emails(client, db, as_teacher, emails, queued):
    res = client.post(
        "/v1/me/teacher/payout-accounts",
        json={"provider": "orange_money", "number": "+237 699 112 233"},
        headers={**as_teacher, **EN},
    )
    assert res.status_code == 201, res.text
    added = next(a for a in res.json() if a["masked"] == "+237 69X XXX 233")
    assert added["name"] == "Orange Money"
    assert added["availableFrom"] is not None
    assert not added["needsReAdd"]
    assert len(emails) == 1 and "payout account was added" in emails[0]["subject"]

    stored = db.get(PayoutAccount, added["id"])
    assert "699112233" not in (stored.number_encrypted or "")

    # Fresh accounts cannot be paid until the hold ends.
    blocked = _request(client, as_teacher, account=added["id"])
    assert blocked.status_code == 409 and "48 hours" in blocked.json()["detail"]

    # Same number twice is refused; so is a malformed one.
    assert client.post(
        "/v1/me/teacher/payout-accounts",
        json={"provider": "orange_money", "number": "699112233"},
        headers=as_teacher,
    ).status_code == 409
    assert client.post(
        "/v1/me/teacher/payout-accounts",
        json={"provider": "mtn_momo", "number": "12345678"},
        headers=as_teacher,
    ).status_code == 422
    assert not queued


def test_accounts_without_a_full_number_must_be_re_added(client, as_teacher):
    # acct-2 predates payouts (masked digits only) and is unverified.
    accounts = client.get("/v1/me/teacher/earnings", headers=as_teacher).json()["accounts"]
    legacy = next(a for a in accounts if a["id"] == "acct-2")
    assert legacy["needsReAdd"]


def test_default_account_and_removal(client, db, as_teacher):
    res = client.post("/v1/me/teacher/payout-accounts/acct-2/default", headers=as_teacher)
    assert res.status_code == 200
    assert [a["id"] for a in res.json() if a["isDefault"]] == ["acct-2"]

    assert client.delete(
        "/v1/me/teacher/payout-accounts/acct-2", headers=as_teacher
    ).status_code == 204
    db.expire_all()
    # The remaining account takes over as default.
    assert db.get(PayoutAccount, "acct-1").is_default


# --------------------------------------------------------------------------
# Withdrawals
# --------------------------------------------------------------------------


def test_withdrawal_claims_whole_entries_and_queues_a_send(client, db, as_teacher, queued):
    # Less than one session's earnings: nothing whole fits.
    assert _request(client, as_teacher, amount=5000).status_code == 409
    # Fapshi's limits.
    assert _request(client, as_teacher, amount=50).status_code == 422
    assert _request(client, as_teacher, amount=600_000).status_code == 422

    res = _request(client, as_teacher, amount=5525)
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["amount"] == 5525 and body["status"] == "requested"

    db.expire_all()
    payout = db.query(Payout).one()
    assert payout.account_id == "acct-1"
    assert db.get(LedgerEntry, "led-1").state == "paying"
    assert queued == [("disburse_payout", {"payout_id": payout.id})]

    wallet = client.get("/v1/me/teacher/earnings", headers=as_teacher).json()["wallet"]
    assert wallet["available"] == 0 and wallet["inTransit"] == 5525

    # The same money cannot be claimed twice.
    assert _request(client, as_teacher, amount=5525).status_code == 409


def test_removing_an_account_with_a_payout_in_flight_is_refused(client, as_teacher, queued):
    assert _request(client, as_teacher).status_code == 201
    assert client.delete(
        "/v1/me/teacher/payout-accounts/acct-1", headers=as_teacher
    ).status_code == 409


# --------------------------------------------------------------------------
# Disbursement and reconciliation
# --------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_successful_payout(client, db, as_teacher, queued, fake_fapshi):
    _request(client, as_teacher)
    payout = db.query(Payout).one()

    assert await payouts.disburse(db, payout.id) == "processing"
    assert fake_fapshi.sent[0]["phone"] == "671234412"
    assert fake_fapshi.sent[0]["medium"] == "mobile money"
    assert fake_fapshi.sent[0]["user_id"] == payout.id
    db.refresh(payout)
    assert payout.provider_ref == "tx-1"

    # Sending again is a no-op: only a "requested" payout goes out.
    assert await payouts.disburse(db, payout.id) == "not requested"
    assert len(fake_fapshi.sent) == 1

    # Still pending at Fapshi: nothing settles.
    assert await payouts.reconcile(db, payout) == "processing"

    fake_fapshi.status = "SUCCESSFUL"
    assert await payouts.reconcile(db, payout) == "paid"
    db.expire_all()
    assert db.get(LedgerEntry, "led-1").state == "paid"


@pytest.mark.asyncio
async def test_failed_payout_returns_the_money(client, db, as_teacher, queued, fake_fapshi):
    _request(client, as_teacher)
    payout = db.query(Payout).one()
    await payouts.disburse(db, payout.id)

    fake_fapshi.status = "FAILED"
    assert await payouts.reconcile(db, payout) == "failed"
    db.expire_all()
    entry = db.get(LedgerEntry, "led-1")
    assert entry.state == "payable" and entry.payout_id is None
    assert "not registered" in db.get(Payout, payout.id).error

    # Back in the balance, so it can be withdrawn again.
    assert _request(client, as_teacher).status_code == 201


@pytest.mark.asyncio
async def test_refused_payout_is_released_at_once(client, db, as_teacher, queued, fake_fapshi):
    fake_fapshi.reject = True
    _request(client, as_teacher)
    payout = db.query(Payout).one()

    assert await payouts.disburse(db, payout.id) == "failed (refused)"
    db.expire_all()
    assert db.get(LedgerEntry, "led-1").state == "payable"


@pytest.mark.asyncio
async def test_lost_answer_is_found_not_resent(client, db, as_teacher, queued, fake_fapshi):
    """Fapshi took the payout but the response never arrived."""
    fake_fapshi.explode = True
    _request(client, as_teacher)
    payout = db.query(Payout).one()

    assert await payouts.disburse(db, payout.id) == "processing (unknown)"
    db.refresh(payout)
    assert payout.status == "processing" and payout.provider_ref is None

    # Too soon to look it up.
    assert await payouts.reconcile(db, payout) == "processing"

    # Later: found under our userId, then settled. Never sent twice.
    payout.sent_at = datetime.now(UTC) - timedelta(minutes=10)
    db.commit()
    fake_fapshi.status = "SUCCESSFUL"
    assert await payouts.reconcile(db, payout) == "paid"
    assert db.get(Payout, payout.id).provider_ref == "tx-1"
    assert len(fake_fapshi.sent) == 1


@pytest.mark.asyncio
async def test_payout_fapshi_never_saw_is_released(client, db, as_teacher, queued, fake_fapshi):
    _request(client, as_teacher)
    payout = db.query(Payout).one()
    # Simulate a crash right after the claim: processing, never reached Fapshi.
    payout.status = "processing"
    payout.sent_at = datetime.now(UTC) - timedelta(minutes=10)
    db.commit()

    # Not yet given up on.
    assert await payouts.reconcile(db, payout) == "processing"

    payout.sent_at = datetime.now(UTC) - timedelta(hours=1)
    db.commit()
    assert await payouts.reconcile(db, payout) == "failed"
    db.expire_all()
    assert db.get(LedgerEntry, "led-1").state == "payable"


@pytest.mark.asyncio
async def test_weekly_batch_pays_the_default_account_once(worker_db, db, seed, fake_fapshi):
    import app.worker as worker

    summary = await worker.run_payout_batch({})
    assert summary.startswith("1 payout(s), 5525 XAF")
    assert fake_fapshi.sent[0]["amount_xaf"] == 5525

    # A second run finds nothing left to claim.
    again = await worker.run_payout_batch({})
    assert again.startswith("0 payout(s)")
    assert len(fake_fapshi.sent) == 1

    fake_fapshi.status = "SUCCESSFUL"
    assert "1 paid" in await worker.reconcile_payouts({})
    db.expire_all()
    assert db.get(LedgerEntry, "led-1").state == "paid"


@pytest.mark.asyncio
async def test_batch_does_nothing_without_payout_credentials(worker_db, db, seed, monkeypatch):
    import app.worker as worker

    monkeypatch.setattr(settings, "fapshi_payout_api_key", "")
    assert await worker.run_payout_batch({}) == "payouts not configured"
    assert db.query(Payout).count() == 0


# --------------------------------------------------------------------------
# Webhook
# --------------------------------------------------------------------------


def test_webhook_checks_the_static_secret(client, monkeypatch):
    monkeypatch.setattr(settings, "fapshi_webhook_secret", "s3cret")
    url = "/v1/webhooks/fapshi"
    assert client.post(url, json={"transId": "x"}).status_code == 401
    assert client.post(url, json={"transId": "x"}, headers={"x-wh-secret": "nope"}).status_code == 401
    ok = client.post(url, json={"transId": "unknown"}, headers={"x-wh-secret": "s3cret"})
    assert ok.status_code == 200 and ok.json()["status"] == "ignored"


@pytest.mark.asyncio
async def test_webhook_settles_a_payout(client, db, as_teacher, queued, fake_fapshi):
    _request(client, as_teacher)
    payout = db.query(Payout).one()
    await payouts.disburse(db, payout.id)

    fake_fapshi.status = "SUCCESSFUL"
    res = client.post("/v1/webhooks/fapshi", json={"transId": "tx-1", "status": "SUCCESSFUL"})
    assert res.json()["status"] == "paid"
    db.expire_all()
    assert db.get(LedgerEntry, "led-1").state == "paid"


# --------------------------------------------------------------------------
# Transcoding (runs the real ffmpeg when it is installed)
# --------------------------------------------------------------------------

needs_ffmpeg = pytest.mark.skipif(
    not (shutil.which(settings.ffmpeg_path) and shutil.which(settings.ffprobe_path)),
    reason="ffmpeg is not installed",
)


@pytest.fixture(name="bucket")
def bucket_fixture(tmp_path, monkeypatch):
    """A local directory standing in for the object store."""
    root = tmp_path / "bucket"
    root.mkdir()

    def head(key):
        p = root / key
        return {"ContentLength": p.stat().st_size, "ContentType": _types.get(key, "")} if p.exists() else None

    def download(key, path):
        shutil.copy(root / key, path)

    def upload(path, key, content_type):
        (root / key).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(path, root / key)
        _types[key] = content_type

    _types: dict[str, str] = {}
    monkeypatch.setattr(storage, "head_object", head)
    monkeypatch.setattr(storage, "download_file", download)
    monkeypatch.setattr(storage, "upload_file", upload)
    monkeypatch.setattr(storage, "presign_playback", lambda key, ttl=None: f"https://cdn.test/{key}")

    def put(key, src: Path, content_type):
        upload(str(src), key, content_type)

    return root, put


def _make_video(path: Path, size: str, seconds: int = 2) -> None:
    subprocess.run(
        [
            settings.ffmpeg_path, "-y", "-hide_banner", "-loglevel", "error",
            "-f", "lavfi", "-i", f"testsrc=size={size}:rate=25:duration={seconds}",
            "-f", "lavfi", "-i", f"sine=frequency=440:duration={seconds}",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", str(path),
        ],
        check=True,
        capture_output=True,
    )


def _height(path: Path) -> tuple[int, int]:
    out = subprocess.run(
        [settings.ffprobe_path, "-v", "error", "-select_streams", "v:0",
         "-show_entries", "stream=width,height", "-of", "csv=p=0", str(path)],
        check=True, capture_output=True, text=True,
    ).stdout.strip()
    w, h = out.split(",")
    return int(w), int(h)


def _asset(db, key, content_type, kind="course_lesson"):
    asset = MediaAsset(owner_id="u-teacher", kind=kind, storage_key=key,
                       content_type=content_type, status="uploaded")
    db.add(asset)
    db.commit()
    return asset


@needs_ffmpeg
@pytest.mark.asyncio
async def test_transcode_makes_renditions_and_a_poster(worker_db, db, seed, bucket, tmp_path):
    import app.worker as worker

    root, put = bucket
    src = tmp_path / "in.mp4"
    _make_video(src, "1280x720")
    put("course_lesson/u-teacher/in.mp4", src, "video/mp4")
    asset = _asset(db, "course_lesson/u-teacher/in.mp4", "video/mp4")

    result = await worker.transcode_media({}, asset_id=asset.id)
    assert result == "ready (720p, 360p)"

    db.expire_all()
    asset = db.get(MediaAsset, asset.id)
    assert asset.status == "ready" and asset.duration_seconds == 2
    assert [r["height"] for r in asset.renditions] == [720, 360]
    assert _height(root / f"renditions/{asset.id}/360p.mp4") == (640, 360)
    assert (root / asset.thumbnail_key).stat().st_size > 0

    # Running again changes nothing.
    assert await worker.transcode_media({}, asset_id=asset.id) == "already ready"


@needs_ffmpeg
@pytest.mark.asyncio
async def test_transcode_never_upscales_and_keeps_portrait(worker_db, db, seed, bucket, tmp_path):
    import app.worker as worker

    root, put = bucket
    src = tmp_path / "phone.mp4"
    _make_video(src, "480x854")
    put("course_lesson/u-teacher/phone.mp4", src, "video/mp4")
    asset = _asset(db, "course_lesson/u-teacher/phone.mp4", "video/mp4")

    assert await worker.transcode_media({}, asset_id=asset.id) == "ready (360p)"
    w, h = _height(root / f"renditions/{asset.id}/360p.mp4")
    assert w == 360 and h > w


@needs_ffmpeg
@pytest.mark.asyncio
async def test_unreadable_video_fails_cleanly(worker_db, db, seed, bucket, tmp_path):
    import app.worker as worker

    _, put = bucket
    junk = tmp_path / "junk.mp4"
    junk.write_bytes(b"this is not a video" * 100)
    put("course_lesson/u-teacher/junk.mp4", junk, "video/mp4")
    asset = _asset(db, "course_lesson/u-teacher/junk.mp4", "video/mp4")

    assert await worker.transcode_media({}, asset_id=asset.id) == "failed"
    db.expire_all()
    failed = db.get(MediaAsset, asset.id)
    assert failed.status == "failed" and failed.error


@pytest.mark.asyncio
async def test_non_video_is_ready_without_encoding(worker_db, db, seed, bucket, tmp_path):
    """Images and PDFs used to be left in "processing" and became unplayable."""
    import app.worker as worker

    _, put = bucket
    pdf = tmp_path / "sheet.pdf"
    pdf.write_bytes(b"%PDF-1.4 test")
    put("lesson_material/u-teacher/sheet.pdf", pdf, "application/pdf")
    asset = _asset(db, "lesson_material/u-teacher/sheet.pdf", "application/pdf",
                   kind="lesson_material")

    assert await worker.transcode_media({}, asset_id=asset.id) == "ready (no encode needed)"


def test_playback_prefers_the_best_rendition(client, db, seed, as_teacher, bucket):
    asset = MediaAsset(
        owner_id="u-teacher", kind="course_lesson", storage_key="course_lesson/u-teacher/a.mov",
        content_type="video/quicktime", status="ready",
        renditions=[{"height": 360, "bitrate": "800k", "key": "renditions/a/360p.mp4"},
                    {"height": 720, "bitrate": "2500k", "key": "renditions/a/720p.mp4"}],
        thumbnail_key="renditions/a/poster.jpg",
    )
    db.add(asset)
    db.commit()

    body = client.get(f"/v1/media/{asset.id}", headers=as_teacher).json()
    assert body["url"].endswith("720p.mp4")
    assert [r["height"] for r in body["renditions"]] == [720, 360]
    assert body["posterUrl"].endswith("poster.jpg")


def test_playback_serves_the_original_while_encoding(client, db, seed, as_teacher, bucket):
    asset = MediaAsset(owner_id="u-teacher", kind="course_lesson",
                       storage_key="course_lesson/u-teacher/b.mp4",
                       content_type="video/mp4", status="processing")
    db.add(asset)
    db.commit()
    body = client.get(f"/v1/media/{asset.id}", headers=as_teacher).json()
    assert body["url"].endswith("b.mp4") and body["renditions"] == []
