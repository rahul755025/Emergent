"""TaskFit backend API tests - comprehensive coverage of all endpoints."""
import os
import uuid
import time
from datetime import datetime, timedelta, timezone
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://habit-collab-app.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

# ---------- Fixtures ----------
@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s

@pytest.fixture(scope="session")
def registered_user(session):
    """Register a fresh test user and return (token, user)."""
    email = f"test_{uuid.uuid4().hex[:8]}@taskfitapp.io"
    password = "testpass123"
    r = session.post(f"{API}/auth/register", json={"email": email, "password": password, "name": "TEST User"})
    assert r.status_code == 200, f"Register failed: {r.status_code} {r.text}"
    data = r.json()
    assert "token" in data and "user" in data
    assert "_id" not in data["user"]
    assert "password_hash" not in data["user"]
    return {"email": email, "password": password, "token": data["token"], "user": data["user"]}

@pytest.fixture(scope="session")
def auth_headers(registered_user):
    return {"Authorization": f"Bearer {registered_user['token']}", "Content-Type": "application/json"}


# ---------- Health ----------
class TestHealth:
    def test_root(self, session):
        r = session.get(f"{API}/")
        assert r.status_code == 200
        assert r.json().get("status") == "ok"


# ---------- Auth ----------
class TestAuth:
    def test_register_duplicate_rejected(self, session, registered_user):
        r = session.post(f"{API}/auth/register", json={
            "email": registered_user["email"], "password": "x", "name": "dup"
        })
        assert r.status_code == 400

    def test_login_success(self, session, registered_user):
        r = session.post(f"{API}/auth/login", json={
            "email": registered_user["email"], "password": registered_user["password"]
        })
        assert r.status_code == 200
        d = r.json()
        assert "token" in d and "_id" not in d["user"]

    def test_login_invalid(self, session, registered_user):
        r = session.post(f"{API}/auth/login", json={"email": registered_user["email"], "password": "wrong"})
        assert r.status_code == 401

    def test_me_ok(self, session, auth_headers, registered_user):
        r = session.get(f"{API}/auth/me", headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["email"] == registered_user["email"]
        assert "_id" not in r.json()

    def test_me_no_token(self, session):
        r = session.get(f"{API}/auth/me")
        assert r.status_code == 401


# ---------- Tasks CRUD ----------
class TestTasks:
    def test_create_and_get(self, session, auth_headers):
        payload = {
            "title": "TEST Task 1", "priority": "high", "due_date": datetime.utcnow().date().isoformat(),
            "subtasks": [{"id": "st_1", "title": "sub 1", "done": False}],
            "checklist": [{"id": "cl_1", "text": "check 1", "done": False}],
        }
        r = session.post(f"{API}/tasks", json=payload, headers=auth_headers)
        assert r.status_code == 200, r.text
        t = r.json()
        assert "_id" not in t
        assert t["title"] == "TEST Task 1"
        assert t["priority"] == "high"
        assert len(t["subtasks"]) == 1
        pytest.task_id = t["task_id"]

        # GET
        g = session.get(f"{API}/tasks/{t['task_id']}", headers=auth_headers)
        assert g.status_code == 200
        assert g.json()["task_id"] == t["task_id"]

    def test_list_tasks(self, session, auth_headers):
        r = session.get(f"{API}/tasks", headers=auth_headers)
        assert r.status_code == 200
        arr = r.json()
        assert isinstance(arr, list) and len(arr) >= 1
        assert all("_id" not in x for x in arr)

    def test_update_task(self, session, auth_headers):
        r = session.put(f"{API}/tasks/{pytest.task_id}", json={"status": "in_progress"}, headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["status"] == "in_progress"

    def test_smart_today(self, session, auth_headers):
        r = session.get(f"{API}/tasks/smart/today", headers=auth_headers)
        assert r.status_code == 200
        arr = r.json()
        assert isinstance(arr, list)
        assert len(arr) <= 5

    def test_complete_awards_xp_and_recurring(self, session, auth_headers, registered_user):
        # Create a recurring daily task
        due = datetime.utcnow().date().isoformat()
        payload = {"title": "TEST Recurring", "priority": "medium", "recurring": "daily", "due_date": due}
        r = session.post(f"{API}/tasks", json=payload, headers=auth_headers)
        assert r.status_code == 200
        rid = r.json()["task_id"]

        # count tasks before completion
        before = len(session.get(f"{API}/tasks", headers=auth_headers).json())

        # Mark done
        r = session.put(f"{API}/tasks/{rid}", json={"status": "done"}, headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["status"] == "done"
        assert r.json()["completed_at"] is not None

        # check XP was awarded via /auth/me
        me = session.get(f"{API}/auth/me", headers=auth_headers).json()
        assert me["xp"] > 0
        assert me["level"] >= 1

        # verify recurring clone created (list count increases by 1)
        after = len(session.get(f"{API}/tasks", headers=auth_headers).json())
        assert after == before + 1, f"Expected recurring clone; before={before} after={after}"

    def test_delete_task(self, session, auth_headers):
        # create+delete
        r = session.post(f"{API}/tasks", json={"title": "TEST Delete", "priority": "low"}, headers=auth_headers)
        tid = r.json()["task_id"]
        d = session.delete(f"{API}/tasks/{tid}", headers=auth_headers)
        assert d.status_code == 200
        assert d.json()["deleted"] == 1
        g = session.get(f"{API}/tasks/{tid}", headers=auth_headers)
        assert g.status_code == 404


# ---------- Comments ----------
class TestComments:
    def test_add_and_list(self, session, auth_headers):
        # create a task
        r = session.post(f"{API}/tasks", json={"title": "TEST Comment Task"}, headers=auth_headers)
        tid = r.json()["task_id"]
        c = session.post(f"{API}/tasks/{tid}/comments", json={"text": "hello world"}, headers=auth_headers)
        assert c.status_code == 200
        assert c.json()["text"] == "hello world"
        assert "_id" not in c.json()
        listed = session.get(f"{API}/tasks/{tid}/comments", headers=auth_headers)
        assert listed.status_code == 200
        assert len(listed.json()) == 1


# ---------- Groups ----------
class TestGroups:
    def test_create_public_and_list(self, session, auth_headers):
        r = session.post(f"{API}/groups", json={"name": "TEST Public Grp", "is_public": True}, headers=auth_headers)
        assert r.status_code == 200
        gid = r.json()["group_id"]
        pytest.group_id = gid

        mine = session.get(f"{API}/groups?scope=mine", headers=auth_headers).json()
        assert any(g["group_id"] == gid for g in mine)
        pub = session.get(f"{API}/groups?scope=public", headers=auth_headers).json()
        assert any(g["group_id"] == gid for g in pub)

    def test_get_group_with_members(self, session, auth_headers):
        r = session.get(f"{API}/groups/{pytest.group_id}", headers=auth_headers)
        assert r.status_code == 200
        assert "member_details" in r.json()
        assert len(r.json()["member_details"]) >= 1
        assert all("password_hash" not in m for m in r.json()["member_details"])

    def test_join_public(self, session, auth_headers):
        # Register another user and join
        email = f"test_{uuid.uuid4().hex[:8]}@taskfitapp.io"
        rr = session.post(f"{API}/auth/register", json={"email": email, "password": "pw12345", "name": "T2"})
        tok = rr.json()["token"]
        hh = {"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}
        j = session.post(f"{API}/groups/{pytest.group_id}/join", json={}, headers=hh)
        assert j.status_code == 200
        assert len(j.json()["members"]) >= 2


# ---------- Fitness ----------
class TestFitness:
    def test_upsert_and_today(self, session, auth_headers):
        today = datetime.utcnow().date().isoformat()
        r = session.post(f"{API}/fitness/log", json={
            "date": today, "steps": 5000, "calories": 220.5, "active_minutes": 30, "distance_km": 3.5
        }, headers=auth_headers)
        assert r.status_code == 200
        assert r.json()["steps"] == 5000

        t = session.get(f"{API}/fitness/today", headers=auth_headers)
        assert t.status_code == 200
        assert t.json()["steps"] == 5000

        # upsert overwrite
        r2 = session.post(f"{API}/fitness/log", json={
            "date": today, "steps": 8000, "calories": 300, "active_minutes": 40, "distance_km": 5
        }, headers=auth_headers)
        assert r2.json()["steps"] == 8000

    def test_history(self, session, auth_headers):
        r = session.get(f"{API}/fitness/history?days=7", headers=auth_headers)
        assert r.status_code == 200
        assert isinstance(r.json(), list)


# ---------- Analytics ----------
class TestAnalytics:
    def test_summary(self, session, auth_headers):
        r = session.get(f"{API}/analytics/summary", headers=auth_headers)
        assert r.status_code == 200
        d = r.json()
        for k in ["total", "done", "todo", "in_progress", "daily_completions",
                  "weekly_completions", "priority_breakdown", "streak", "xp", "level",
                  "badges", "suggestion"]:
            assert k in d, f"Missing key {k}"
        assert len(d["daily_completions"]) == 7
        assert len(d["weekly_completions"]) == 4
        assert set(d["priority_breakdown"].keys()) == {"low", "medium", "high", "urgent"}

    def test_badges_list(self, session, auth_headers):
        r = session.get(f"{API}/analytics/badges", headers=auth_headers)
        assert r.status_code == 200
        arr = r.json()
        assert len(arr) == 8
        assert all({"code", "name", "description", "unlocked"} <= set(b.keys()) for b in arr)
        # user has completed a task => at least first_step unlocked
        assert any(b["code"] == "first_step" and b["unlocked"] for b in arr)
