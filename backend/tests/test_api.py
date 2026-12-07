import uuid

import pytest
from sqlalchemy import update

from tests.conftest import auth

pytestmark = pytest.mark.asyncio


async def make_admin(user_id: uuid.UUID):
    from app.core.db import Profile, get_engine

    async with get_engine().begin() as conn:
        await conn.execute(update(Profile).where(Profile.id == user_id).values(role="super_admin"))


# ------------------------------------------------------------------ auth
async def test_requires_token(client):
    r = await client.get("/api/v1/me")
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "unauthorized"


@pytest.mark.parametrize(
    "kw",
    [
        {"secret": "wrong-secret-" + "y" * 40},
        {"exp_in": -120},
        {"aud": "anon"},
        {"iss": "https://evil.example.com/auth/v1"},
    ],
)
async def test_rejects_bad_tokens(client, kw):
    r = await client.get("/api/v1/me", headers=auth(uuid.uuid4(), **kw))
    assert r.status_code == 401


async def test_rejects_alg_none(client):
    import jwt

    tok = jwt.encode({"sub": str(uuid.uuid4()), "aud": "authenticated", "exp": 9999999999}, key=None, algorithm="none")
    r = await client.get("/api/v1/me", headers={"Authorization": f"Bearer {tok}"})
    assert r.status_code == 401


async def test_me_creates_profile(client, users):
    a, _, _ = users
    r = await client.get("/api/v1/me", headers=auth(a))
    assert r.status_code == 200
    body = r.json()
    assert body["me"]["id"] == str(a) and body["me"]["role"] == "user" and body["acting"] is False


async def test_security_headers(client, users):
    r = await client.get("/api/v1/me", headers=auth(users[0]))
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
    assert "x-request-id" in r.headers


# ---------------------------------------------------------------- config
async def test_default_config_and_update(client, users):
    a, _, _ = users
    r = await client.get("/api/v1/config", headers=auth(a))
    assert r.status_code == 200
    cfg, ver = r.json()["config"], r.json()["version"]
    assert {"daily", "spending", "savings", "food", "gym"} <= set(cfg["modules"])

    cfg["options"]["spend_categories"]["groups"][0]["items"].append("Gifts")
    cfg["navigation"][0]["label"] = "Dashboard"
    r = await client.put("/api/v1/config", json={"version": ver, "config": cfg}, headers=auth(a))
    assert r.status_code == 200, r.text
    assert r.json()["version"] == ver + 1

    # stale version is rejected (optimistic concurrency)
    r = await client.put("/api/v1/config", json={"version": ver, "config": cfg}, headers=auth(a))
    assert r.status_code == 409


async def test_invalid_config_rejected(client, users):
    a, _, _ = users
    cfg = (await client.get("/api/v1/config", headers=auth(a))).json()
    bad = cfg["config"]
    bad["navigation"].append({"key": "x", "label": "X", "module": "does_not_exist"})
    r = await client.put("/api/v1/config", json={"version": cfg["version"], "config": bad}, headers=auth(a))
    assert r.status_code == 422

    bad = (await client.get("/api/v1/config", headers=auth(a))).json()["config"]
    bad["modules"]["daily"]["evil"] = "<script>"
    r = await client.put("/api/v1/config", json={"version": cfg["version"], "config": bad}, headers=auth(a))
    assert r.status_code == 422


async def test_day_plan(client, users):
    r = await client.get("/api/v1/plan/2026-12-07", headers=auth(users[0]))
    p = r.json()
    assert p["values"]["run_km"] == 3.0
    assert p["gym"]["title"] == "Push"
    assert p["gym"]["exercises"][0] == {"name": "Barbell bench press", "sets": 3, "reps": "5-8"}
    r = await client.get("/api/v1/plan/2026-12-14", headers=auth(users[0]))
    assert r.json()["gym"]["exercises"][0]["sets"] == 4  # full-volume week
    r = await client.get("/api/v1/plan/2026-12-10", headers=auth(users[0]))
    assert r.json()["gym"]["title"] == "Upper"


# --------------------------------------------------------------- entries
async def test_day_record_validation_and_roundtrip(client, users):
    a, _, _ = users
    h = auth(a)
    ok = {"data": {"run_km": 3, "pushups": 90, "steps": True, "reading_notes": "Compounding habits"}}
    r = await client.put("/api/v1/modules/daily/days/2026-12-03", json=ok, headers=h)
    assert r.status_code == 200, r.text
    r = await client.get("/api/v1/modules/daily/days/2026-12-03", headers=h)
    assert r.json()["data"]["pushups"] == 90

    for bad in ({"run_km": -1}, {"steps": "yes"}, {"unknown": 1}, {"pushups": "abc"}):
        r = await client.put("/api/v1/modules/daily/days/2026-12-03", json={"data": bad}, headers=h)
        assert r.status_code == 422, bad


async def test_log_items_crud_and_isolation(client, users):
    a, b, _ = users
    r = await client.post(
        "/api/v1/modules/spending/items",
        json={"date": "2026-12-03", "data": {"amount": 100, "category": "Clothes", "note": "jeans"}},
        headers=auth(a),
    )
    assert r.status_code == 201, r.text
    item_id = r.json()["id"]

    # bad category / missing required
    r = await client.post(
        "/api/v1/modules/spending/items",
        json={"date": "2026-12-03", "data": {"amount": 100, "category": "Hacking"}},
        headers=auth(a),
    )
    assert r.status_code == 422
    r = await client.post(
        "/api/v1/modules/spending/items", json={"date": "2026-12-03", "data": {"category": "Food"}}, headers=auth(a)
    )
    assert r.status_code == 422

    # user B can't see, edit or delete user A's item
    r = await client.get("/api/v1/modules/spending/items?start=2026-12-01&end=2026-12-31", headers=auth(b))
    assert r.json() == []
    r = await client.patch(f"/api/v1/modules/spending/items/{item_id}", json={"data": {"amount": 1}}, headers=auth(b))
    assert r.status_code == 404
    r = await client.delete(f"/api/v1/modules/spending/items/{item_id}", headers=auth(b))
    assert r.status_code == 404

    r = await client.patch(f"/api/v1/modules/spending/items/{item_id}", json={"data": {"amount": 150}}, headers=auth(a))
    assert r.json()["data"]["amount"] == 150
    r = await client.delete(f"/api/v1/modules/spending/items/{item_id}", headers=auth(a))
    assert r.status_code == 204


async def test_unknown_module_and_wrong_type(client, users):
    h = auth(users[0])
    r = await client.post("/api/v1/modules/nope/items", json={"date": "2026-12-03", "data": {}}, headers=h)
    assert r.status_code == 404
    r = await client.put("/api/v1/modules/spending/days/2026-12-03", json={"data": {}}, headers=h)
    assert r.status_code == 404


async def test_analytics(client, users):
    h = auth(users[0])
    for amt, cat, d in (
        (100, "Clothes", "2026-12-03"),
        (200, "Ration/Groceries", "2026-12-03"),
        (50, "Food", "2026-12-04"),
    ):
        await client.post(
            "/api/v1/modules/spending/items", json={"date": d, "data": {"amount": amt, "category": cat}}, headers=h
        )
    r = await client.get("/api/v1/analytics/spending?start=2026-12-01&end=2026-12-31", headers=h)
    a = r.json()
    assert a["totals"]["amount"] == 350 and a["count"] == 3 and a["days_logged"] == 2
    assert a["groups"]["category"]["Clothes"]["amount"] == 100
    assert a["top"]["amount"][0]["data"]["amount"] == 200


# ----------------------------------------------------------------- admin
async def test_act_as_requires_super_admin(client, users):
    a, b, _ = users
    await client.get("/api/v1/me", headers=auth(b))
    r = await client.get("/api/v1/config", headers={**auth(a), "X-Act-As": str(b)})
    assert r.status_code == 403
    r = await client.get("/api/v1/admin/users", headers=auth(a))
    assert r.status_code == 403


async def test_super_admin_can_open_user_and_is_audited(client, users):
    admin, nitin, _ = users
    await client.get("/api/v1/me", headers=auth(admin))
    await client.get("/api/v1/me", headers=auth(nitin, email="nitin@example.com"))
    await make_admin(admin)

    r = await client.get("/api/v1/admin/users", headers=auth(admin))
    assert {u["id"] for u in r.json()} == {str(admin), str(nitin)}

    h = {**auth(admin), "X-Act-As": str(nitin)}
    r = await client.get("/api/v1/me", headers=h)
    assert r.json()["acting"] is True and r.json()["viewing"]["id"] == str(nitin)
    r = await client.post(
        "/api/v1/modules/gym/items",
        json={
            "date": "2026-12-07",
            "data": {"exercise": "Barbell bench press", "sets": "3", "reps": "6,6,5", "kg": 70},
        },
        headers=h,
    )
    assert r.status_code == 201, r.text

    # the item belongs to Nitin, not the admin
    r = await client.get("/api/v1/modules/gym/items?start=2026-12-01&end=2026-12-31", headers=auth(nitin))
    assert len(r.json()) == 1
    r = await client.get("/api/v1/modules/gym/items?start=2026-12-01&end=2026-12-31", headers=auth(admin))
    assert r.json() == []

    r = await client.get(f"/api/v1/admin/audit?user_id={nitin}", headers=auth(admin))
    assert r.json()[0]["action"] == "item.create"

    r = await client.get("/api/v1/me", headers={**auth(admin), "X-Act-As": str(uuid.uuid4())})
    assert r.status_code == 404


async def test_body_too_large(client, users):
    big = "x" * 700_000
    r = await client.put(
        "/api/v1/modules/daily/days/2026-12-03",
        content=f'{{"data":{{"p1_notes":"{big}"}}}}',
        headers={**auth(users[0]), "Content-Type": "application/json"},
    )
    assert r.status_code == 413


async def test_parallel_first_requests(client):
    import asyncio

    u = uuid.uuid4()
    rs = await asyncio.gather(*[client.get(path, headers=auth(u)) for path in ["/api/v1/me", "/api/v1/config"] * 3])
    assert all(r.status_code == 200 for r in rs), [r.status_code for r in rs]
