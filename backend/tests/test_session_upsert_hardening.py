"""
Hardening tests for iteration_3:

1. Backend UPSERT on /api/auth/google/session:
   - Simulate the endpoint's upsert code path directly against MongoDB
     (we cannot mint a real Emergent session_token, so we exercise the
     `db.user_sessions.update_one(..., upsert=True)` path twice with the
     same session_token and assert no duplicate-key error and only ONE row.
   - Also call the endpoint twice with an invalid sid and confirm both
     return 401 (no 500 second time).

2. Regression: /api/auth/google/session invalid-sid contract still holds.
"""
import os
import uuid
import asyncio
from datetime import timedelta

import pytest
import requests
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo.errors import DuplicateKeyError

BASE_URL = os.environ.get(
    "EXPO_PUBLIC_BACKEND_URL",
    "https://habit-collab-app.preview.emergentagent.com",
).rstrip("/")
API = f"{BASE_URL}/api"

# Direct DB access mirrors what the backend does (localhost mongo, same DB).
MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "test_database")


# ---------- 1. Direct DB upsert simulation ----------
class TestUserSessionsUpsert:
    @pytest.fixture(scope="class")
    def db(self):
        client = AsyncIOMotorClient(MONGO_URL)
        return client[DB_NAME]

    @pytest.fixture(scope="class")
    def event_loop(self):
        loop = asyncio.new_event_loop()
        yield loop
        loop.close()

    def test_unique_index_exists_on_session_token(self, db, event_loop):
        async def _run():
            info = await db.user_sessions.index_information()
            # Look for an index that covers session_token and is unique
            found = False
            for name, spec in info.items():
                keys = spec.get("key", [])
                if any(k[0] == "session_token" for k in keys) and spec.get("unique"):
                    found = True
                    break
            assert found, f"expected unique index on session_token, got: {info}"
        event_loop.run_until_complete(_run())

    def test_upsert_same_session_token_twice_no_error(self, db, event_loop):
        """This is the exact code path used by /auth/google/session after the hardening.
        Calling update_one(..., upsert=True) twice with the same session_token must
        NOT raise DuplicateKeyError and must yield exactly one row."""
        session_token = f"TEST_hardening_{uuid.uuid4().hex}"
        user_id = f"TEST_usr_{uuid.uuid4().hex[:8]}"
        from datetime import datetime, timezone

        async def _do_upsert():
            await db.user_sessions.update_one(
                {"session_token": session_token},
                {
                    "$set": {
                        "session_token": session_token,
                        "user_id": user_id,
                        "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
                    },
                    "$setOnInsert": {"created_at": datetime.now(timezone.utc)},
                },
                upsert=True,
            )

        async def _run():
            try:
                await _do_upsert()
                await _do_upsert()  # second call must not blow up
            except DuplicateKeyError as e:
                pytest.fail(f"upsert raised DuplicateKeyError on second call: {e}")

            # Verify exactly ONE row exists
            count = await db.user_sessions.count_documents({"session_token": session_token})
            assert count == 1, f"expected exactly 1 row after two upserts, got {count}"

            # Cleanup
            await db.user_sessions.delete_many({"session_token": session_token})

        event_loop.run_until_complete(_run())

    def test_insert_then_upsert_is_idempotent(self, db, event_loop):
        """Extra scenario: pre-existing row + endpoint's upsert path must merge, not fail."""
        session_token = f"TEST_hardening_pre_{uuid.uuid4().hex}"
        user_id = f"TEST_usr_{uuid.uuid4().hex[:8]}"
        from datetime import datetime, timezone

        async def _run():
            # Pre-existing row (as if a previous login already inserted it)
            await db.user_sessions.insert_one({
                "session_token": session_token,
                "user_id": user_id,
                "created_at": datetime.now(timezone.utc),
                "expires_at": datetime.now(timezone.utc) + timedelta(days=1),
            })
            # Endpoint's upsert path runs
            new_expiry = datetime.now(timezone.utc) + timedelta(days=7)
            await db.user_sessions.update_one(
                {"session_token": session_token},
                {
                    "$set": {
                        "session_token": session_token,
                        "user_id": user_id,
                        "expires_at": new_expiry,
                    },
                    "$setOnInsert": {"created_at": datetime.now(timezone.utc)},
                },
                upsert=True,
            )
            rows = await db.user_sessions.find({"session_token": session_token}).to_list(10)
            assert len(rows) == 1, f"expected 1 row, got {len(rows)}"
            # expiry should have been updated
            row = rows[0]
            assert row["expires_at"] is not None
            # cleanup
            await db.user_sessions.delete_many({"session_token": session_token})

        event_loop.run_until_complete(_run())


# ---------- 2. Endpoint-level: invalid sid called twice ----------
class TestGoogleSessionEndpointDouble:
    def test_invalid_sid_called_twice_returns_401_both_times(self):
        bogus = "bogus_sid_double_" + uuid.uuid4().hex
        r1 = requests.post(f"{API}/auth/google/session", json={"session_id": bogus})
        r2 = requests.post(f"{API}/auth/google/session", json={"session_id": bogus})
        assert r1.status_code == 401, f"first call: expected 401, got {r1.status_code}: {r1.text}"
        assert r2.status_code == 401, f"second call: expected 401, got {r2.status_code}: {r2.text}"
        assert r1.json().get("detail") == "Invalid session"
        assert r2.json().get("detail") == "Invalid session"


# ---------- 3. Regression smoke ----------
class TestRegressionSmoke:
    def test_demo_login_still_works(self):
        r = requests.post(f"{API}/auth/login", json={"email": "demo@taskfit.app", "password": "demo1234"})
        assert r.status_code == 200, r.text
        assert "token" in r.json()

    def test_me_with_demo_token(self):
        r = requests.post(f"{API}/auth/login", json={"email": "demo@taskfit.app", "password": "demo1234"})
        tok = r.json()["token"]
        me = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {tok}"})
        assert me.status_code == 200
        assert me.json()["email"] == "demo@taskfit.app"

    def test_tasks_list_regression(self):
        r = requests.post(f"{API}/auth/login", json={"email": "demo@taskfit.app", "password": "demo1234"})
        tok = r.json()["token"]
        r2 = requests.get(f"{API}/tasks", headers={"Authorization": f"Bearer {tok}"})
        assert r2.status_code == 200
        assert isinstance(r2.json(), list)
