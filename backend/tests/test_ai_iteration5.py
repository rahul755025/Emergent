"""Iteration 5 - AI + Productivity endpoints for Momentum redesign.

Covers:
- GET /api/productivity/score
- GET /api/ai/planner
- GET /api/ai/recommendations
- Regression sanity for prior endpoints (habits/tasks/fitness/recap/leaderboard).
"""
import os
import uuid
import pytest
import requests

BASE = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "http://localhost:8001").rstrip("/")
API = f"{BASE}/api"


@pytest.fixture(scope="module")
def auth():
    email = f"TEST_ai5_{uuid.uuid4().hex[:8]}@example.com"
    r = requests.post(
        f"{API}/auth/register",
        json={"email": email, "password": "pw12345", "name": "AI Tester"},
        timeout=20,
    )
    assert r.status_code == 200, r.text
    d = r.json()
    return {"token": d["token"], "user": d["user"], "email": email}


@pytest.fixture(scope="module")
def headers(auth):
    return {"Authorization": f"Bearer {auth['token']}"}


# ==================== Productivity Score ====================
class TestProductivityScore:
    def test_score_shape_and_bounds_for_empty_user(self, headers):
        r = requests.get(f"{API}/productivity/score", headers=headers, timeout=20)
        assert r.status_code == 200, r.text
        d = r.json()
        # top-level keys
        for k in ("score", "band", "components", "trend"):
            assert k in d, f"missing {k}"
        # score range
        assert isinstance(d["score"], int)
        assert 0 <= d["score"] <= 100
        # band
        assert d["band"] in ("excellent", "strong", "steady", "warming")
        # empty user with 0 activity → warming (score 0)
        assert d["score"] == 0
        assert d["band"] == "warming"
        # components structure
        c = d["components"]
        for key in ("habits", "tasks", "streak", "fitness"):
            assert key in c
            assert "pct" in c[key]
        assert c["habits"] == {"done": 0, "total": 0, "pct": 0}
        assert c["fitness"]["goal"] == 10000
        # trend
        assert isinstance(d["trend"], list)
        assert len(d["trend"]) == 7
        for entry in d["trend"]:
            assert set(entry.keys()) >= {"date", "label", "score"}
            assert 0 <= entry["score"] <= 100

    def test_score_reflects_habit_completion_weighting(self, headers):
        # Create 1 habit and complete it → habits pct = 100 → score += 40
        r = requests.post(
            f"{API}/habits",
            json={"name": "TEST_score_h", "icon": "leaf", "color": "#22c55e", "category": "mind"},
            headers=headers,
            timeout=20,
        )
        assert r.status_code == 200
        hid = r.json()["habit_id"]

        r = requests.post(f"{API}/habits/{hid}/complete", headers=headers, timeout=20)
        assert r.status_code == 200

        r = requests.get(f"{API}/productivity/score", headers=headers, timeout=20)
        assert r.status_code == 200
        d = r.json()
        # habits component 100% pct
        assert d["components"]["habits"]["pct"] == 100
        # score should include habits weight (40) + streak_pct (streak=1/30) rounded
        # We assert score >= 40 as a floor
        assert d["score"] >= 40, d
        assert d["band"] in ("steady", "strong", "excellent")

        # cleanup
        requests.delete(f"{API}/habits/{hid}", headers=headers, timeout=20)

    def test_score_requires_auth(self):
        r = requests.get(f"{API}/productivity/score", timeout=20)
        assert r.status_code == 401


# ==================== AI Planner ====================
class TestAIPlanner:
    def test_planner_shape(self, headers):
        r = requests.get(f"{API}/ai/planner", headers=headers, timeout=20)
        assert r.status_code == 200, r.text
        d = r.json()
        for k in ("top_tasks", "top_habits", "focus_suggestion"):
            assert k in d, f"missing {k}"
        assert isinstance(d["top_tasks"], list)
        assert len(d["top_tasks"]) <= 3
        assert isinstance(d["top_habits"], list)
        assert len(d["top_habits"]) <= 3
        assert isinstance(d["focus_suggestion"], str)
        assert len(d["focus_suggestion"]) > 5

    def test_planner_prioritises_urgent_tasks_and_pending_habits(self, headers):
        # Create 4 tasks with different priorities
        created = []
        for i, prio in enumerate(["low", "medium", "high", "urgent"]):
            r = requests.post(
                f"{API}/tasks",
                json={"title": f"TEST_pl_{prio}", "priority": prio},
                headers=headers,
                timeout=20,
            )
            assert r.status_code == 200
            created.append(r.json()["task_id"])

        # Create 2 habits (both pending → no complete)
        h_ids = []
        for i in range(2):
            r = requests.post(
                f"{API}/habits",
                json={"name": f"TEST_pl_h{i}", "icon": "leaf", "color": "#22c55e", "category": "mind"},
                headers=headers,
                timeout=20,
            )
            h_ids.append(r.json()["habit_id"])

        r = requests.get(f"{API}/ai/planner", headers=headers, timeout=20)
        assert r.status_code == 200
        d = r.json()
        top_titles = [t["title"] for t in d["top_tasks"]]
        assert len(top_titles) <= 3
        # urgent must appear first
        assert top_titles[0] == "TEST_pl_urgent"
        # habits: at most 3 pending
        assert len(d["top_habits"]) <= 3
        for h in d["top_habits"]:
            assert h.get("done_today", False) is False or "done_today" not in h  # pending

        # cleanup
        for tid in created:
            requests.delete(f"{API}/tasks/{tid}", headers=headers, timeout=20)
        for hid in h_ids:
            requests.delete(f"{API}/habits/{hid}", headers=headers, timeout=20)

    def test_planner_requires_auth(self):
        r = requests.get(f"{API}/ai/planner", timeout=20)
        assert r.status_code == 401


# ==================== AI Recommendations ====================
class TestAIRecommendations:
    def test_recs_shape_and_max_4(self, headers):
        r = requests.get(f"{API}/ai/recommendations", headers=headers, timeout=20)
        assert r.status_code == 200, r.text
        tips = r.json()
        assert isinstance(tips, list)
        assert 1 <= len(tips) <= 4
        for t in tips:
            assert "icon" in t and isinstance(t["icon"], str)
            assert "title" in t and isinstance(t["title"], str)
            assert "body" in t and isinstance(t["body"], str)
            # cta may be None or str
            assert "cta" in t

    def test_recs_adapt_to_no_habits_user(self, auth):
        # brand-new user (auth fixture) with no habits should get the "Add your first habit" tip
        email2 = f"TEST_ai5b_{uuid.uuid4().hex[:8]}@example.com"
        r = requests.post(
            f"{API}/auth/register",
            json={"email": email2, "password": "pw12345", "name": "Fresh User"},
            timeout=20,
        )
        assert r.status_code == 200
        tok = r.json()["token"]
        h2 = {"Authorization": f"Bearer {tok}"}
        r = requests.get(f"{API}/ai/recommendations", headers=h2, timeout=20)
        assert r.status_code == 200
        tips = r.json()
        titles = [t["title"].lower() for t in tips]
        # Expect an add-first-habit tip AND an ignite streak tip
        assert any("first habit" in t for t in titles), titles
        assert any("streak" in t for t in titles), titles

    def test_recs_requires_auth(self):
        r = requests.get(f"{API}/ai/recommendations", timeout=20)
        assert r.status_code == 401


# ==================== Regression smoke ====================
class TestRegression:
    def test_root_still_momentum(self):
        r = requests.get(f"{API}/", timeout=20)
        assert r.status_code == 200
        assert r.json().get("app") == "Momentum"

    def test_habits_today(self, headers):
        r = requests.get(f"{API}/habits/today", headers=headers, timeout=20)
        assert r.status_code == 200
        d = r.json()
        for k in ("habits", "total", "done", "pct"):
            assert k in d

    def test_habits_heatmap(self, headers):
        r = requests.get(f"{API}/habits/heatmap?days=28", headers=headers, timeout=20)
        assert r.status_code == 200
        g = r.json()
        assert isinstance(g, list) and len(g) == 28

    def test_leaderboard_global(self, headers):
        r = requests.get(f"{API}/leaderboard?scope=global", headers=headers, timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_recap_weekly(self, headers):
        r = requests.get(f"{API}/recap/weekly", headers=headers, timeout=20)
        assert r.status_code == 200
        d = r.json()
        for k in ("habit_completions", "tasks_done", "total_steps", "highlights"):
            assert k in d

    def test_fitness_flow(self, headers):
        r = requests.post(
            f"{API}/fitness/log",
            json={"date": "2026-01-16", "steps": 6000, "calories": 220, "active_minutes": 25, "distance_km": 4.2},
            headers=headers,
            timeout=20,
        )
        assert r.status_code == 200
        r = requests.get(f"{API}/fitness/today", headers=headers, timeout=20)
        assert r.status_code == 200
        r = requests.get(f"{API}/fitness/history?days=7", headers=headers, timeout=20)
        assert r.status_code == 200

    def test_notifications(self, headers):
        r = requests.get(f"{API}/notifications", headers=headers, timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_activity_feed(self, headers):
        r = requests.get(f"{API}/activity/feed", headers=headers, timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json(), list)
