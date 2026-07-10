"""Momentum backend tests - habits, activity, challenges, leaderboard, recap, notifications."""
import os
import pytest
import requests
import uuid

BASE = os.environ.get('EXPO_PUBLIC_BACKEND_URL', 'http://localhost:8001').rstrip('/')
API = f"{BASE}/api"


@pytest.fixture(scope="module")
def auth():
    email = f"TEST_mom_{uuid.uuid4().hex[:8]}@example.com"
    r = requests.post(f"{API}/auth/register", json={"email": email, "password": "pw12345", "name": "Momentum Tester"})
    assert r.status_code == 200, r.text
    d = r.json()
    return {"token": d["token"], "user": d["user"], "email": email}


@pytest.fixture(scope="module")
def headers(auth):
    return {"Authorization": f"Bearer {auth['token']}"}


# ==== Rebrand root ====
def test_root_rebranded_to_momentum():
    r = requests.get(f"{API}/")
    assert r.status_code == 200
    d = r.json()
    assert d.get("app") == "Momentum"


# ==== Regression: email/password login for demo user ====
def test_demo_login_still_works():
    r = requests.post(f"{API}/auth/login", json={"email": "demo@taskfit.app", "password": "demo1234"})
    # It may or may not exist — accept 200 or 401. If 200, ensure token
    if r.status_code == 200:
        assert "token" in r.json()
    else:
        assert r.status_code == 401


# ==== Habits CRUD ====
def test_habit_create_list_update_delete(headers):
    payload = {"name": "TEST_Meditate", "icon": "leaf", "color": "#22c55e",
               "category": "mind", "target_days_per_week": 5}
    r = requests.post(f"{API}/habits", json=payload, headers=headers)
    assert r.status_code == 200, r.text
    h = r.json()
    assert h["name"] == "TEST_Meditate"
    assert h["icon"] == "leaf"
    assert h["color"] == "#22c55e"
    assert h["category"] == "mind"
    assert h["target_days_per_week"] == 5
    assert h.get("streak") == 0
    hid = h["habit_id"]

    # List
    r = requests.get(f"{API}/habits", headers=headers)
    assert r.status_code == 200
    lst = r.json()
    assert any(x["habit_id"] == hid for x in lst)
    found = next(x for x in lst if x["habit_id"] == hid)
    assert "done_today" in found
    assert found["done_today"] is False

    # Update
    r = requests.put(f"{API}/habits/{hid}", json={"name": "TEST_Meditate2", "color": "#000000"}, headers=headers)
    assert r.status_code == 200
    assert r.json()["name"] == "TEST_Meditate2"

    # Delete
    r = requests.delete(f"{API}/habits/{hid}", headers=headers)
    assert r.status_code == 200
    assert r.json()["deleted"] == 1


# ==== Habit complete/uncomplete/streak/xp/activity ====
def test_habit_complete_updates_streak_xp_activity(headers, auth):
    r = requests.post(f"{API}/habits", json={"name": "TEST_Read", "icon": "book", "color": "#f59e0b", "category": "mind"}, headers=headers)
    hid = r.json()["habit_id"]

    # Complete first time
    r = requests.post(f"{API}/habits/{hid}/complete", headers=headers)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d.get("xp_gain") == 10
    assert d["habit"]["streak"] == 1
    assert d["habit"]["total_completions"] == 1
    assert d["habit"]["best_streak"] == 1
    assert d["user"]["xp"] >= 10
    assert d["user"]["streak"] >= 1

    # Idempotent - same day
    r2 = requests.post(f"{API}/habits/{hid}/complete", headers=headers)
    assert r2.status_code == 200
    assert r2.json().get("already") is True

    # today endpoint
    r = requests.get(f"{API}/habits/today", headers=headers)
    assert r.status_code == 200
    t = r.json()
    assert t["total"] >= 1
    assert t["done"] >= 1
    assert t["pct"] > 0

    # activity feed contains habit_complete
    r = requests.get(f"{API}/activity/feed", headers=headers)
    assert r.status_code == 200
    feed = r.json()
    assert any(a["type"] == "habit_complete" for a in feed)
    act_id = next(a["activity_id"] for a in feed if a["type"] == "habit_complete")

    # React
    r = requests.post(f"{API}/activity/{act_id}/react", json={"emoji": "🔥"}, headers=headers)
    assert r.status_code == 200

    # Comment
    r = requests.post(f"{API}/activity/{act_id}/comment", json={"text": "TEST_nice"}, headers=headers)
    assert r.status_code == 200
    assert r.json()["text"] == "TEST_nice"

    # Uncomplete
    r = requests.post(f"{API}/habits/{hid}/uncomplete", headers=headers)
    assert r.status_code == 200
    hh = r.json()["habit"]
    assert hh["streak"] == 0

    # cleanup
    requests.delete(f"{API}/habits/{hid}", headers=headers)


# ==== Heatmap ====
def test_habits_heatmap(headers):
    r = requests.get(f"{API}/habits/heatmap?days=30", headers=headers)
    assert r.status_code == 200, r.text
    grid = r.json()
    assert isinstance(grid, list)
    assert len(grid) == 30
    assert all("date" in c and "count" in c for c in grid)


# ==== Notifications ====
def test_notifications_endpoint(headers):
    r = requests.get(f"{API}/notifications", headers=headers)
    assert r.status_code == 200
    assert isinstance(r.json(), list)


# ==== Weekly Recap ====
def test_recap_weekly(headers):
    r = requests.get(f"{API}/recap/weekly", headers=headers)
    assert r.status_code == 200, r.text
    d = r.json()
    for k in ("habit_completions", "tasks_done", "total_steps", "active_days", "streak", "xp", "level", "highlights"):
        assert k in d, f"missing key {k}"
    assert isinstance(d["highlights"], list) and len(d["highlights"]) >= 1


# ==== Leaderboard ====
def test_leaderboard_global(headers, auth):
    r = requests.get(f"{API}/leaderboard?scope=global", headers=headers)
    assert r.status_code == 200
    lb = r.json()
    assert isinstance(lb, list)
    assert len(lb) <= 50
    if lb:
        assert "rank" in lb[0] and "is_me" in lb[0]
        # Ensure current user has is_me true if they appear
        me_rows = [r for r in lb if r["is_me"]]
        # at most 1 me row
        assert len(me_rows) <= 1


# ==== Groups + Challenges + group leaderboard ====
def test_groups_challenges_and_group_leaderboard(headers, auth):
    r = requests.post(f"{API}/groups", json={"name": "TEST_Grp", "description": "d", "is_public": True}, headers=headers)
    assert r.status_code == 200
    gid = r.json()["group_id"]

    # Group leaderboard
    r = requests.get(f"{API}/leaderboard?scope=group&group_id={gid}", headers=headers)
    assert r.status_code == 200
    grows = r.json()
    assert isinstance(grows, list)
    assert any(g["is_me"] for g in grows)
    assert "weekly_completions" in grows[0]

    # Create challenge
    r = requests.post(f"{API}/groups/{gid}/challenges",
                      json={"title": "TEST_50 habits", "target": 50, "unit": "completions", "end_date": "2099-01-01"},
                      headers=headers)
    assert r.status_code == 200, r.text
    ch = r.json()
    cid = ch["challenge_id"]
    assert ch["current"] == 0

    # Contribute
    r = requests.post(f"{API}/challenges/{cid}/contribute?amount=3", headers=headers)
    assert r.status_code == 200
    assert r.json()["current"] == 3


# ==== Regression: prior task endpoints ====
def test_task_regression(headers):
    r = requests.post(f"{API}/tasks", json={"title": "TEST_regr", "priority": "medium"}, headers=headers)
    assert r.status_code == 200
    tid = r.json()["task_id"]

    r = requests.get(f"{API}/tasks", headers=headers)
    assert r.status_code == 200
    assert any(t["task_id"] == tid for t in r.json())

    r = requests.get(f"{API}/tasks/smart/today", headers=headers)
    assert r.status_code == 200

    r = requests.get(f"{API}/analytics/summary", headers=headers)
    assert r.status_code == 200
    assert "completion_rate" in r.json()

    r = requests.get(f"{API}/analytics/badges", headers=headers)
    assert r.status_code == 200
    assert isinstance(r.json(), list)

    # fitness log + today + history
    r = requests.post(f"{API}/fitness/log", json={"date": "2026-01-15", "steps": 5000, "calories": 200, "active_minutes": 30, "distance_km": 3.5}, headers=headers)
    assert r.status_code == 200
    r = requests.get(f"{API}/fitness/today", headers=headers)
    assert r.status_code == 200
    r = requests.get(f"{API}/fitness/history?days=7", headers=headers)
    assert r.status_code == 200

    requests.delete(f"{API}/tasks/{tid}", headers=headers)


def test_auth_me(headers):
    r = requests.get(f"{API}/auth/me", headers=headers)
    assert r.status_code == 200
    assert "user_id" in r.json()
    assert "password_hash" not in r.json()


def test_unauth_habits_returns_401():
    r = requests.get(f"{API}/habits")
    assert r.status_code == 401
