"""
Tests for the Emergent Google OAuth session exchange endpoint.
POST /api/auth/google/session - accepts {session_id}, calls Emergent auth
provider, upserts user, returns {token, user}. On invalid session_id -> 401.
Also runs quick regression tests on email/password auth to ensure no break.
"""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://habit-collab-app.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"


@pytest.fixture(scope="module")
def api_client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


# -------------------- Google OAuth session endpoint --------------------
class TestGoogleSessionEndpoint:
    def test_endpoint_exists_and_rejects_invalid_sid(self, api_client):
        """Contract: POST /api/auth/google/session with bogus sid must return 401."""
        r = api_client.post(f"{API}/auth/google/session", json={"session_id": "bogus_sid_zzz_" + uuid.uuid4().hex})
        assert r.status_code == 401, f"expected 401, got {r.status_code}: {r.text}"
        body = r.json()
        assert body.get("detail") == "Invalid session"

    def test_missing_session_id_returns_422(self, api_client):
        r = api_client.post(f"{API}/auth/google/session", json={})
        assert r.status_code == 422, f"expected 422 pydantic error, got {r.status_code}: {r.text}"

    def test_empty_session_id_returns_401(self, api_client):
        r = api_client.post(f"{API}/auth/google/session", json={"session_id": ""})
        # empty string reaches upstream and upstream returns non-200 -> 401
        assert r.status_code == 401, f"expected 401 for empty sid, got {r.status_code}: {r.text}"


# -------------------- Email/Password regression --------------------
class TestEmailAuthRegression:
    def test_demo_login(self, api_client):
        r = api_client.post(f"{API}/auth/login", json={"email": "demo@taskfit.app", "password": "demo1234"})
        assert r.status_code == 200, f"demo login failed: {r.status_code} {r.text}"
        data = r.json()
        assert "token" in data and isinstance(data["token"], str) and len(data["token"]) > 10
        assert data["user"]["email"] == "demo@taskfit.app"

    def test_me_with_bearer(self, api_client):
        r = api_client.post(f"{API}/auth/login", json={"email": "demo@taskfit.app", "password": "demo1234"})
        token = r.json()["token"]
        me = api_client.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me.status_code == 200
        assert me.json()["email"] == "demo@taskfit.app"

    def test_me_missing_bearer_returns_401(self, api_client):
        r = api_client.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_register_then_login_new_user(self, api_client):
        email = f"TEST_gs_{uuid.uuid4().hex[:8]}@taskfitapp.io"
        r = api_client.post(f"{API}/auth/register", json={"email": email, "password": "Passw0rd!", "name": "GS Test"})
        assert r.status_code == 200, r.text
        tok = r.json()["token"]
        # login
        r2 = api_client.post(f"{API}/auth/login", json={"email": email, "password": "Passw0rd!"})
        assert r2.status_code == 200
        # /me
        me = api_client.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {tok}"})
        assert me.status_code == 200
        assert me.json()["email"] == email.lower()


# -------------------- Downstream regression (auth-gated) --------------------
class TestAuthGatedRegression:
    @pytest.fixture(scope="class")
    def token(self):
        r = requests.post(f"{API}/auth/login", json={"email": "demo@taskfit.app", "password": "demo1234"})
        assert r.status_code == 200
        return r.json()["token"]

    def _h(self, token):
        return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

    def test_tasks_list(self, token):
        r = requests.get(f"{API}/tasks", headers=self._h(token))
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_analytics_summary(self, token):
        r = requests.get(f"{API}/analytics/summary", headers=self._h(token))
        assert r.status_code == 200
        b = r.json()
        for k in ("total", "done", "todo", "daily_completions", "weekly_completions", "priority_breakdown", "badges", "suggestion"):
            assert k in b, f"missing {k}"

    def test_analytics_badges(self, token):
        r = requests.get(f"{API}/analytics/badges", headers=self._h(token))
        assert r.status_code == 200
        assert len(r.json()) == 8

    def test_fitness_today(self, token):
        r = requests.get(f"{API}/fitness/today", headers=self._h(token))
        assert r.status_code == 200
        assert "steps" in r.json()

    def test_groups_mine(self, token):
        r = requests.get(f"{API}/groups?scope=mine", headers=self._h(token))
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_smart_today(self, token):
        r = requests.get(f"{API}/tasks/smart/today", headers=self._h(token))
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_create_and_delete_task(self, token):
        payload = {"title": "TEST_gs_task", "priority": "high", "status": "todo"}
        r = requests.post(f"{API}/tasks", headers=self._h(token), json=payload)
        assert r.status_code == 200
        tid = r.json()["task_id"]
        g = requests.get(f"{API}/tasks/{tid}", headers=self._h(token))
        assert g.status_code == 200
        assert g.json()["title"] == "TEST_gs_task"
        d = requests.delete(f"{API}/tasks/{tid}", headers=self._h(token))
        assert d.status_code == 200
        assert d.json()["deleted"] == 1
