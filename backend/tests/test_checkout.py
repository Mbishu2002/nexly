"""Web checkout: packages, starting a payment, the return page's status poll."""

import pytest

from app.models import Payment, User
from app.services import fapshi


@pytest.fixture(name="fapshi_pay")
def fapshi_pay_fixture(monkeypatch):
    """Fapshi's collection API, faked. `state.status` is what it reports."""

    class State:
        def __init__(self) -> None:
            self.status = "PENDING"
            self.initiated: list[dict] = []
            self.lookups = 0

    state = State()

    async def initiate(**kwargs):
        state.initiated.append(kwargs)
        return {"transId": f"tx-{len(state.initiated)}", "link": "https://pay.example/abc"}

    async def lookup(trans_id):
        state.lookups += 1
        return {"transId": trans_id, "status": state.status}

    monkeypatch.setattr(fapshi, "initiate_payment", initiate)
    monkeypatch.setattr(fapshi, "get_payment_status", lookup)
    return state


def _credits(db, uid="u-student"):
    db.expire_all()
    return db.get(User, uid).pass_credits


def test_packages_are_public_and_priced(client):
    packages = client.get("/v1/web/packages").json()
    assert {p["id"] for p in packages} == {"trial", "pack5", "pack10"}
    assert all(p["amountXaf"] > 0 and p["credits"] > 0 for p in packages)


def test_checkout_sends_the_payer_back_to_the_site(client, db, seed, as_student, fapshi_pay):
    res = client.post(
        "/v1/web/checkout", json={"packageId": "pack5", "phone": "670000000"}, headers=as_student
    )
    assert res.status_code == 200
    body = res.json()
    assert body["paymentUrl"] == "https://pay.example/abc"
    sent = fapshi_pay.initiated[0]
    assert sent["redirect_url"].endswith(f"/checkout/return?payment={body['paymentId']}")
    assert db.get(Payment, body["paymentId"]).provider_ref == "tx-1"

    # The same package twice in a row is fine (the placeholder ref is unique).
    again = client.post(
        "/v1/web/checkout", json={"packageId": "pack5", "phone": "670000000"}, headers=as_student
    )
    assert again.status_code == 200


def test_return_page_poll_grants_credits_once(client, db, seed, as_student, fapshi_pay):
    before = _credits(db)
    pid = client.post(
        "/v1/web/checkout", json={"packageId": "pack5", "phone": "670000000"}, headers=as_student
    ).json()["paymentId"]

    status = client.get(f"/v1/web/payments/{pid}", headers=as_student).json()
    assert status["status"] == "pending" and status["passCredits"] == before

    fapshi_pay.status = "SUCCESSFUL"
    status = client.get(f"/v1/web/payments/{pid}", headers=as_student).json()
    assert status["status"] == "successful" and status["passCredits"] == before + 5

    # The webhook arriving afterwards, and later polls, change nothing.
    client.post("/v1/webhooks/fapshi", json={"transId": "tx-1"})
    lookups = fapshi_pay.lookups
    status = client.get(f"/v1/web/payments/{pid}", headers=as_student).json()
    assert status["passCredits"] == before + 5 and _credits(db) == before + 5
    # A final state is not looked up again.
    assert fapshi_pay.lookups == lookups


def test_success_is_never_undone(client, db, seed, as_student, fapshi_pay):
    pid = client.post(
        "/v1/web/checkout", json={"packageId": "trial", "phone": "670000000"}, headers=as_student
    ).json()["paymentId"]
    fapshi_pay.status = "SUCCESSFUL"
    assert (
        client.post("/v1/webhooks/fapshi", json={"transId": "tx-1"}).json()["status"]
        == "successful"
    )
    fapshi_pay.status = "FAILED"
    assert (
        client.post("/v1/webhooks/fapshi", json={"transId": "tx-1"}).json()["status"]
        == "successful"
    )
    db.expire_all()
    assert db.get(Payment, pid).status == "successful"


def test_payment_status_is_private(client, seed, as_student, as_outsider, fapshi_pay):
    pid = client.post(
        "/v1/web/checkout", json={"packageId": "trial", "phone": "670000000"}, headers=as_student
    ).json()["paymentId"]
    assert client.get(f"/v1/web/payments/{pid}", headers=as_outsider).status_code == 404
    assert client.get(f"/v1/web/payments/{pid}").status_code == 401
