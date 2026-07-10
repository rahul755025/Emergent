from fastapi import FastAPI, APIRouter, HTTPException, Header, Depends
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import uuid
import bcrypt
import jwt as pyjwt
import httpx
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone, timedelta

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

MONGO_URL = os.environ['MONGO_URL']
DB_NAME = os.environ['DB_NAME']
JWT_SECRET = os.environ.get('JWT_SECRET', 'momentum-dev-secret-change-me-2026')
JWT_ALG = 'HS256'
JWT_EXP_DAYS = 30

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="Momentum API")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger("momentum")

# ==================== HELPERS ====================
def now_utc() -> datetime:
    return datetime.now(timezone.utc)

def today_iso() -> str:
    return now_utc().date().isoformat()

def new_id(prefix: str = "id") -> str:
    return f"{prefix}_{uuid.uuid4().hex[:12]}"

def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()

def check_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False

def make_jwt(user_id: str) -> str:
    payload = {
        "user_id": user_id,
        "exp": now_utc() + timedelta(days=JWT_EXP_DAYS),
        "iat": now_utc(),
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)

def decode_jwt(token: str) -> Optional[str]:
    try:
        data = pyjwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
        return data.get("user_id")
    except Exception:
        return None

def strip_id(doc: Optional[Dict]) -> Optional[Dict]:
    if not doc:
        return doc
    doc.pop("_id", None)
    return doc

async def get_current_user(authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    token = authorization.split(" ", 1)[1].strip()
    user_id = decode_jwt(token)
    if user_id:
        user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
        if user:
            return user
    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if session:
        exp = session.get("expires_at")
        if isinstance(exp, datetime) and exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if exp and exp > now_utc():
            user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
            if user:
                return user
    raise HTTPException(status_code=401, detail="Invalid or expired token")

# ==================== MODELS ====================
class RegisterInput(BaseModel):
    email: EmailStr
    password: str
    name: str

class LoginInput(BaseModel):
    email: EmailStr
    password: str

class GoogleSessionInput(BaseModel):
    session_id: str

# --- Habits ---
class HabitCreate(BaseModel):
    name: str
    icon: str = "star"                # ionicons name
    color: str = "#FF6B00"
    category: str = "general"         # health, focus, fitness, mind, general, etc
    target_days_per_week: int = 7
    reminder_time: Optional[str] = None  # "HH:MM"

class HabitUpdate(BaseModel):
    name: Optional[str] = None
    icon: Optional[str] = None
    color: Optional[str] = None
    category: Optional[str] = None
    target_days_per_week: Optional[int] = None
    reminder_time: Optional[str] = None
    archived: Optional[bool] = None

class SubTask(BaseModel):
    id: str = Field(default_factory=lambda: new_id("st"))
    title: str
    done: bool = False

class ChecklistItem(BaseModel):
    id: str = Field(default_factory=lambda: new_id("cl"))
    text: str
    done: bool = False

class TaskCreate(BaseModel):
    title: str
    description: Optional[str] = ""
    priority: str = "medium"
    status: str = "todo"
    due_date: Optional[str] = None
    due_time: Optional[str] = None
    tags: List[str] = []
    subtasks: List[SubTask] = []
    checklist: List[ChecklistItem] = []
    recurring: Optional[str] = None
    group_id: Optional[str] = None
    assignee_id: Optional[str] = None

class TaskUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    priority: Optional[str] = None
    status: Optional[str] = None
    due_date: Optional[str] = None
    due_time: Optional[str] = None
    tags: Optional[List[str]] = None
    subtasks: Optional[List[SubTask]] = None
    checklist: Optional[List[ChecklistItem]] = None
    recurring: Optional[str] = None
    group_id: Optional[str] = None
    assignee_id: Optional[str] = None

class CommentCreate(BaseModel):
    text: str

class GroupCreate(BaseModel):
    name: str
    description: Optional[str] = ""
    is_public: bool = False

class FitnessLog(BaseModel):
    date: str
    steps: int = 0
    calories: float = 0
    active_minutes: int = 0
    distance_km: float = 0

class ReactionInput(BaseModel):
    emoji: str  # "🔥", "👏", "💪", "❤️"

class ChallengeCreate(BaseModel):
    title: str
    description: Optional[str] = ""
    target: int
    unit: str = "completions"   # completions | steps | tasks
    end_date: str               # YYYY-MM-DD

# ==================== AUTH ====================
@api.post("/auth/register")
async def register(inp: RegisterInput):
    email = inp.email.lower().strip()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = new_id("usr")
    user = {
        "user_id": user_id,
        "email": email,
        "name": inp.name,
        "password_hash": hash_password(inp.password),
        "provider": "email",
        "picture": None,
        "xp": 0,
        "level": 1,
        "streak": 0,
        "last_active_date": None,
        "badges": [],
        "freeze_tokens": 3,  # start with 3 freeze tokens
        "created_at": now_utc(),
    }
    await db.users.insert_one(user)
    token = make_jwt(user_id)
    user.pop("password_hash", None)
    strip_id(user)
    return {"token": token, "user": user}

@api.post("/auth/login")
async def login(inp: LoginInput):
    email = inp.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not user.get("password_hash"):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if not check_password(inp.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    strip_id(user)
    user.pop("password_hash", None)
    token = make_jwt(user["user_id"])
    return {"token": token, "user": user}

@api.post("/auth/google/session")
async def google_session(inp: GoogleSessionInput):
    async with httpx.AsyncClient(timeout=30) as hx:
        r = await hx.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": inp.session_id},
        )
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid session")
    data = r.json()
    email = data.get("email", "").lower().strip()
    if not email:
        raise HTTPException(status_code=400, detail="No email from provider")

    existing = await db.users.find_one({"email": email})
    if existing:
        user_id = existing["user_id"]
        await db.users.update_one({"user_id": user_id}, {"$set": {
            "name": data.get("name") or existing.get("name"),
            "picture": data.get("picture") or existing.get("picture"),
        }})
    else:
        user_id = new_id("usr")
        await db.users.insert_one({
            "user_id": user_id, "email": email,
            "name": data.get("name", email.split("@")[0]),
            "picture": data.get("picture"),
            "provider": "google",
            "xp": 0, "level": 1, "streak": 0, "last_active_date": None,
            "badges": [], "freeze_tokens": 3,
            "created_at": now_utc(),
        })
    session_token = data.get("session_token")
    await db.user_sessions.update_one(
        {"session_token": session_token},
        {"$set": {"session_token": session_token, "user_id": user_id,
                  "expires_at": now_utc() + timedelta(days=7)},
         "$setOnInsert": {"created_at": now_utc()}},
        upsert=True,
    )
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0, "password_hash": 0})
    return {"token": session_token, "user": user}

@api.get("/auth/me")
async def me(user=Depends(get_current_user)):
    user.pop("password_hash", None)
    return user

@api.post("/auth/logout")
async def logout(authorization: Optional[str] = Header(None)):
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1]
        await db.user_sessions.delete_one({"session_token": token})
    return {"ok": True}

# ==================== ACTIVITY FEED HELPER ====================
async def post_activity(user: Dict, type_: str, meta: Dict):
    """Post activity that friends in shared groups will see."""
    # Groups the user is in
    grps = await db.groups.find({"members": user["user_id"]}, {"_id": 0, "group_id": 1}).to_list(500)
    group_ids = [g["group_id"] for g in grps]
    doc = {
        "activity_id": new_id("act"),
        "user_id": user["user_id"],
        "user_name": user.get("name"),
        "user_picture": user.get("picture"),
        "type": type_,
        "meta": meta,
        "group_ids": group_ids,
        "reactions": {},
        "comments": [],
        "created_at": now_utc(),
    }
    await db.activity.insert_one(doc)
    return strip_id(doc)

# ==================== BADGES + XP ====================
BADGE_DEFS = [
    ("first_step", "First Step", "Complete your first habit", lambda u: u["habit_completions"] >= 1),
    ("streak_3", "On Fire", "3 day streak", lambda u: u["streak"] >= 3),
    ("streak_7", "Week Warrior", "7 day streak", lambda u: u["streak"] >= 7),
    ("streak_30", "Month Master", "30 day streak", lambda u: u["streak"] >= 30),
    ("streak_100", "Century", "100 day streak", lambda u: u["streak"] >= 100),
    ("bronze_ten", "Bronze", "10 habit completions", lambda u: u["habit_completions"] >= 10),
    ("silver_fifty", "Silver", "50 habit completions", lambda u: u["habit_completions"] >= 50),
    ("gold_hundred", "Gold", "100 habit completions", lambda u: u["habit_completions"] >= 100),
    ("early_bird", "Early Bird", "Complete before 9AM", lambda u: u.get("early", False)),
]

async def maybe_update_streak_on_completion(user: Dict) -> Dict:
    """Update user's streak/xp/badges after a habit completion today. Returns fresh user doc."""
    today = today_iso()
    last = user.get("last_active_date")
    streak = user.get("streak", 0)
    if last == today:
        # already counted today, no change to streak
        pass
    elif last == (now_utc().date() - timedelta(days=1)).isoformat():
        streak += 1
    else:
        streak = 1

    xp_gain = 10
    new_xp = user.get("xp", 0) + xp_gain
    new_level = 1 + new_xp // 100

    hc = await db.habit_completions.count_documents({"owner_id": user["user_id"]})
    early = now_utc().hour < 9
    ctx = {"habit_completions": hc, "streak": streak, "early": early}
    existing = set(user.get("badges", []))
    new_b = list(existing)
    for code, _n, _d, cond in BADGE_DEFS:
        if code not in existing and cond(ctx):
            new_b.append(code)

    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {
        "xp": new_xp, "level": new_level, "streak": streak,
        "last_active_date": today, "badges": new_b,
    }})
    return await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0, "password_hash": 0})

# ==================== HABITS ====================
@api.post("/habits")
async def create_habit(inp: HabitCreate, user=Depends(get_current_user)):
    doc = inp.model_dump()
    doc.update({
        "habit_id": new_id("hbt"),
        "owner_id": user["user_id"],
        "streak": 0,
        "best_streak": 0,
        "total_completions": 0,
        "last_completed_date": None,
        "archived": False,
        "created_at": now_utc(),
    })
    await db.habits.insert_one(doc)
    strip_id(doc)
    return doc

@api.get("/habits")
async def list_habits(user=Depends(get_current_user), include_archived: bool = False):
    q: Dict[str, Any] = {"owner_id": user["user_id"]}
    if not include_archived:
        q["archived"] = {"$ne": True}
    cursor = db.habits.find(q, {"_id": 0}).sort("created_at", 1)
    habits = await cursor.to_list(500)
    # Attach today's completion status
    today = today_iso()
    ids = [h["habit_id"] for h in habits]
    done_today = set()
    if ids:
        async for c in db.habit_completions.find({"habit_id": {"$in": ids}, "date": today, "owner_id": user["user_id"]}, {"_id": 0, "habit_id": 1}):
            done_today.add(c["habit_id"])
    for h in habits:
        h["done_today"] = h["habit_id"] in done_today
    return habits

@api.put("/habits/{habit_id}")
async def update_habit(habit_id: str, inp: HabitUpdate, user=Depends(get_current_user)):
    h = await db.habits.find_one({"habit_id": habit_id, "owner_id": user["user_id"]})
    if not h:
        raise HTTPException(404, "Not found")
    updates = {k: v for k, v in inp.model_dump(exclude_unset=True).items() if v is not None}
    updates["updated_at"] = now_utc()
    await db.habits.update_one({"habit_id": habit_id}, {"$set": updates})
    return await db.habits.find_one({"habit_id": habit_id}, {"_id": 0})

@api.delete("/habits/{habit_id}")
async def delete_habit(habit_id: str, user=Depends(get_current_user)):
    await db.habit_completions.delete_many({"habit_id": habit_id, "owner_id": user["user_id"]})
    r = await db.habits.delete_one({"habit_id": habit_id, "owner_id": user["user_id"]})
    return {"deleted": r.deleted_count}

@api.post("/habits/{habit_id}/complete")
async def complete_habit(habit_id: str, user=Depends(get_current_user)):
    h = await db.habits.find_one({"habit_id": habit_id, "owner_id": user["user_id"]})
    if not h:
        raise HTTPException(404, "Not found")
    today = today_iso()
    exists = await db.habit_completions.find_one({"habit_id": habit_id, "date": today, "owner_id": user["user_id"]})
    if exists:
        return {"already": True, "habit": strip_id(h)}

    # Compute habit streak: consecutive days ending today (with freeze support)
    last = h.get("last_completed_date")
    y = (now_utc().date() - timedelta(days=1)).isoformat()
    new_streak = 1
    if last == y:
        new_streak = h.get("streak", 0) + 1
    elif last and last < y:
        # missed days — consume freeze if available
        gap = (now_utc().date() - datetime.strptime(last, "%Y-%m-%d").date()).days - 1
        ft = user.get("freeze_tokens", 0)
        if gap <= ft:
            # freeze covers the gap
            new_streak = h.get("streak", 0) + 1
            await db.users.update_one({"user_id": user["user_id"]}, {"$inc": {"freeze_tokens": -gap}})

    best = max(h.get("best_streak", 0), new_streak)
    await db.habits.update_one({"habit_id": habit_id}, {
        "$set": {"streak": new_streak, "best_streak": best, "last_completed_date": today},
        "$inc": {"total_completions": 1},
    })
    await db.habit_completions.insert_one({
        "hc_id": new_id("hc"),
        "habit_id": habit_id,
        "owner_id": user["user_id"],
        "date": today,
        "completed_at": now_utc(),
    })

    fresh_user = await maybe_update_streak_on_completion(user)
    fresh_habit = await db.habits.find_one({"habit_id": habit_id}, {"_id": 0})

    # Post activity
    await post_activity(user, "habit_complete", {
        "habit_id": habit_id, "habit_name": h["name"], "habit_icon": h.get("icon"),
        "habit_color": h.get("color"), "streak": new_streak,
    })

    return {"habit": fresh_habit, "user": fresh_user, "xp_gain": 10}

@api.post("/habits/{habit_id}/uncomplete")
async def uncomplete_habit(habit_id: str, user=Depends(get_current_user)):
    today = today_iso()
    r = await db.habit_completions.delete_one({"habit_id": habit_id, "date": today, "owner_id": user["user_id"]})
    if r.deleted_count > 0:
        h = await db.habits.find_one({"habit_id": habit_id})
        if h:
            new_streak = max(0, h.get("streak", 0) - 1)
            update: Dict[str, Any] = {"$set": {"streak": new_streak}, "$inc": {"total_completions": -1}}
            if h.get("last_completed_date") == today:
                update["$set"]["last_completed_date"] = None
            await db.habits.update_one({"habit_id": habit_id}, update)
    fresh_habit = await db.habits.find_one({"habit_id": habit_id}, {"_id": 0})
    return {"habit": fresh_habit}

@api.get("/habits/heatmap")
async def habits_heatmap(user=Depends(get_current_user), days: int = 30):
    start = (now_utc().date() - timedelta(days=days - 1)).isoformat()
    completions = await db.habit_completions.find({"owner_id": user["user_id"], "date": {"$gte": start}}, {"_id": 0}).to_list(5000)
    by_date: Dict[str, int] = {}
    for c in completions:
        by_date[c["date"]] = by_date.get(c["date"], 0) + 1
    grid = []
    for i in range(days):
        d = (now_utc().date() - timedelta(days=days - 1 - i)).isoformat()
        grid.append({"date": d, "count": by_date.get(d, 0)})
    return grid

@api.get("/habits/today")
async def habits_today(user=Depends(get_current_user)):
    habits = await list_habits(user=user)
    total = len(habits)
    done = sum(1 for h in habits if h.get("done_today"))
    return {"habits": habits, "total": total, "done": done, "pct": (done / total * 100) if total else 0}

# ==================== ACTIVITY FEED + REACTIONS ====================
@api.get("/activity/feed")
async def activity_feed(user=Depends(get_current_user), limit: int = 50):
    grps = await db.groups.find({"members": user["user_id"]}, {"_id": 0, "group_id": 1}).to_list(500)
    group_ids = [g["group_id"] for g in grps]
    # Show self + friends-in-shared-groups
    q: Dict[str, Any] = {"$or": [{"user_id": user["user_id"]}, {"group_ids": {"$in": group_ids}}]}
    cursor = db.activity.find(q, {"_id": 0}).sort("created_at", -1).limit(limit)
    return await cursor.to_list(limit)

@api.post("/activity/{activity_id}/react")
async def react(activity_id: str, inp: ReactionInput, user=Depends(get_current_user)):
    a = await db.activity.find_one({"activity_id": activity_id})
    if not a:
        raise HTTPException(404, "Not found")
    key = f"reactions.{inp.emoji}"
    # increment
    await db.activity.update_one({"activity_id": activity_id}, {"$inc": {key: 1}})
    return {"ok": True}

@api.post("/activity/{activity_id}/comment")
async def comment_activity(activity_id: str, inp: CommentCreate, user=Depends(get_current_user)):
    a = await db.activity.find_one({"activity_id": activity_id})
    if not a:
        raise HTTPException(404, "Not found")
    c = {
        "comment_id": new_id("cmt"),
        "user_id": user["user_id"],
        "user_name": user.get("name"),
        "user_picture": user.get("picture"),
        "text": inp.text,
        "created_at": now_utc(),
    }
    await db.activity.update_one({"activity_id": activity_id}, {"$push": {"comments": c}})
    return c

# ==================== TASKS ====================
def compute_xp_for_task(task: Dict) -> int:
    base = {"low": 5, "medium": 10, "high": 20, "urgent": 30}.get(task.get("priority", "medium"), 10)
    base += len(task.get("subtasks", [])) * 2
    base += len(task.get("checklist", [])) * 1
    return base

@api.post("/tasks")
async def create_task(inp: TaskCreate, user=Depends(get_current_user)):
    doc = inp.model_dump()
    doc["subtasks"] = [s if isinstance(s, dict) else s.model_dump() for s in doc.get("subtasks", [])]
    doc["checklist"] = [c if isinstance(c, dict) else c.model_dump() for c in doc.get("checklist", [])]
    doc.update({
        "task_id": new_id("tsk"),
        "owner_id": user["user_id"],
        "created_at": now_utc(),
        "updated_at": now_utc(),
        "completed_at": None,
    })
    await db.tasks.insert_one(doc)
    strip_id(doc)
    return doc

@api.get("/tasks")
async def list_tasks(user=Depends(get_current_user), status: Optional[str] = None, group_id: Optional[str] = None):
    q: Dict[str, Any] = {"$or": [{"owner_id": user["user_id"]}, {"assignee_id": user["user_id"]}]}
    if status: q["status"] = status
    if group_id: q["group_id"] = group_id
    cursor = db.tasks.find(q, {"_id": 0}).sort("created_at", -1)
    return await cursor.to_list(1000)

@api.get("/tasks/smart/today")
async def smart_today(user=Depends(get_current_user)):
    today = today_iso()
    priority_rank = {"urgent": 4, "high": 3, "medium": 2, "low": 1}
    tasks = await db.tasks.find({
        "$or": [{"owner_id": user["user_id"]}, {"assignee_id": user["user_id"]}],
        "status": {"$in": ["todo", "in_progress"]},
    }, {"_id": 0}).to_list(500)

    def score(t):
        s = priority_rank.get(t.get("priority", "medium"), 2) * 10
        dd = t.get("due_date")
        if dd == today: s += 20
        elif dd and dd < today: s += 30
        elif dd:
            try:
                days = (datetime.strptime(dd, "%Y-%m-%d").date() - now_utc().date()).days
                if 0 < days <= 3: s += 10 - days
            except Exception: pass
        return -s
    tasks.sort(key=score)
    return tasks[:5]

@api.get("/tasks/{task_id}")
async def get_task(task_id: str, user=Depends(get_current_user)):
    task = await db.tasks.find_one({"task_id": task_id}, {"_id": 0})
    if not task:
        raise HTTPException(status_code=404, detail="Not found")
    return task

@api.put("/tasks/{task_id}")
async def update_task(task_id: str, inp: TaskUpdate, user=Depends(get_current_user)):
    task = await db.tasks.find_one({"task_id": task_id})
    if not task:
        raise HTTPException(status_code=404, detail="Not found")
    updates = {k: v for k, v in inp.model_dump(exclude_unset=True).items() if v is not None}
    if "subtasks" in updates:
        updates["subtasks"] = [s if isinstance(s, dict) else s.model_dump() for s in updates["subtasks"]]
    if "checklist" in updates:
        updates["checklist"] = [c if isinstance(c, dict) else c.model_dump() for c in updates["checklist"]]
    updates["updated_at"] = now_utc()

    awarded_xp = 0
    if updates.get("status") == "done" and task.get("status") != "done":
        updates["completed_at"] = now_utc()
        awarded_xp = compute_xp_for_task({**task, **updates})
    elif updates.get("status") and updates["status"] != "done":
        updates["completed_at"] = None

    await db.tasks.update_one({"task_id": task_id}, {"$set": updates})
    fresh = await db.tasks.find_one({"task_id": task_id}, {"_id": 0})

    if awarded_xp > 0:
        new_xp = user.get("xp", 0) + awarded_xp
        new_level = 1 + new_xp // 100
        await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"xp": new_xp, "level": new_level}})
        await post_activity(user, "task_done", {"task_id": task_id, "task_title": fresh.get("title"), "priority": fresh.get("priority"), "xp": awarded_xp})
        rec = fresh.get("recurring")
        if rec and rec in ("daily", "weekly", "monthly") and fresh.get("due_date"):
            try:
                d = datetime.strptime(fresh["due_date"], "%Y-%m-%d").date()
                delta = {"daily": timedelta(days=1), "weekly": timedelta(days=7), "monthly": timedelta(days=30)}[rec]
                new_due = (d + delta).isoformat()
                clone = {**fresh}
                clone.pop("_id", None)
                clone["task_id"] = new_id("tsk")
                clone["status"] = "todo"
                clone["completed_at"] = None
                clone["created_at"] = now_utc()
                clone["updated_at"] = now_utc()
                clone["due_date"] = new_due
                await db.tasks.insert_one(clone)
            except Exception as e:
                logger.warning(f"recurring clone failed: {e}")
    return fresh

@api.delete("/tasks/{task_id}")
async def delete_task(task_id: str, user=Depends(get_current_user)):
    r = await db.tasks.delete_one({"task_id": task_id, "owner_id": user["user_id"]})
    return {"deleted": r.deleted_count}

@api.post("/tasks/{task_id}/comments")
async def add_task_comment(task_id: str, inp: CommentCreate, user=Depends(get_current_user)):
    task = await db.tasks.find_one({"task_id": task_id})
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    c = {
        "comment_id": new_id("cmt"),
        "task_id": task_id,
        "user_id": user["user_id"],
        "user_name": user.get("name"),
        "user_picture": user.get("picture"),
        "text": inp.text,
        "created_at": now_utc(),
    }
    await db.comments.insert_one(c)
    strip_id(c)
    return c

@api.get("/tasks/{task_id}/comments")
async def list_task_comments(task_id: str, user=Depends(get_current_user)):
    cursor = db.comments.find({"task_id": task_id}, {"_id": 0}).sort("created_at", 1)
    return await cursor.to_list(500)

# ==================== GROUPS + CHALLENGES ====================
@api.post("/groups")
async def create_group(inp: GroupCreate, user=Depends(get_current_user)):
    gid = new_id("grp")
    doc = {
        "group_id": gid,
        "name": inp.name,
        "description": inp.description,
        "is_public": inp.is_public,
        "owner_id": user["user_id"],
        "members": [user["user_id"]],
        "created_at": now_utc(),
    }
    await db.groups.insert_one(doc)
    strip_id(doc)
    return doc

@api.get("/groups")
async def list_groups(user=Depends(get_current_user), scope: str = "mine"):
    q = {"is_public": True} if scope == "public" else {"members": user["user_id"]}
    cursor = db.groups.find(q, {"_id": 0}).sort("created_at", -1)
    return await cursor.to_list(500)

@api.post("/groups/{group_id}/join")
async def join_group(group_id: str, user=Depends(get_current_user)):
    grp = await db.groups.find_one({"group_id": group_id})
    if not grp:
        raise HTTPException(404, "Group not found")
    if not grp.get("is_public") and user["user_id"] not in grp.get("members", []):
        raise HTTPException(403, "Private group")
    await db.groups.update_one({"group_id": group_id}, {"$addToSet": {"members": user["user_id"]}})
    return await db.groups.find_one({"group_id": group_id}, {"_id": 0})

@api.post("/groups/{group_id}/leave")
async def leave_group(group_id: str, user=Depends(get_current_user)):
    await db.groups.update_one({"group_id": group_id}, {"$pull": {"members": user["user_id"]}})
    return {"ok": True}

@api.get("/groups/{group_id}")
async def get_group(group_id: str, user=Depends(get_current_user)):
    grp = await db.groups.find_one({"group_id": group_id}, {"_id": 0})
    if not grp:
        raise HTTPException(404, "Not found")
    members = await db.users.find({"user_id": {"$in": grp.get("members", [])}}, {"_id": 0, "password_hash": 0}).to_list(500)
    grp["member_details"] = members
    # active challenges
    challenges = await db.challenges.find({"group_id": group_id, "end_date": {"$gte": today_iso()}}, {"_id": 0}).to_list(50)
    grp["challenges"] = challenges
    return grp

@api.post("/groups/{group_id}/challenges")
async def create_challenge(group_id: str, inp: ChallengeCreate, user=Depends(get_current_user)):
    grp = await db.groups.find_one({"group_id": group_id})
    if not grp or user["user_id"] not in grp.get("members", []):
        raise HTTPException(403, "Not a member")
    doc = inp.model_dump()
    doc.update({
        "challenge_id": new_id("chl"),
        "group_id": group_id,
        "created_by": user["user_id"],
        "current": 0,
        "contributors": {},   # user_id -> count
        "created_at": now_utc(),
    })
    await db.challenges.insert_one(doc)
    strip_id(doc)
    return doc

@api.post("/challenges/{challenge_id}/contribute")
async def contribute_challenge(challenge_id: str, amount: int = 1, user=Depends(get_current_user)):
    ch = await db.challenges.find_one({"challenge_id": challenge_id})
    if not ch:
        raise HTTPException(404, "Not found")
    key = f"contributors.{user['user_id']}"
    await db.challenges.update_one({"challenge_id": challenge_id}, {"$inc": {"current": amount, key: amount}})
    return await db.challenges.find_one({"challenge_id": challenge_id}, {"_id": 0})

# ==================== LEADERBOARD ====================
@api.get("/leaderboard")
async def leaderboard(user=Depends(get_current_user), scope: str = "global", group_id: Optional[str] = None, period: str = "week"):
    # Build member set
    if scope == "group" and group_id:
        grp = await db.groups.find_one({"group_id": group_id})
        if not grp:
            raise HTTPException(404, "Group not found")
        members = grp.get("members", [])
    else:
        # global: top 50 by XP
        users_all = await db.users.find({}, {"_id": 0, "password_hash": 0}).sort("xp", -1).limit(50).to_list(50)
        return [
            {"user_id": u["user_id"], "name": u.get("name"), "picture": u.get("picture"),
             "xp": u.get("xp", 0), "level": u.get("level", 1), "streak": u.get("streak", 0),
             "rank": i + 1, "is_me": u["user_id"] == user["user_id"]}
            for i, u in enumerate(users_all)
        ]
    # Group scope: rank by weekly completions
    week_ago = (now_utc().date() - timedelta(days=7)).isoformat()
    result = []
    for uid in members:
        u = await db.users.find_one({"user_id": uid}, {"_id": 0, "password_hash": 0})
        if not u: continue
        hc = await db.habit_completions.count_documents({"owner_id": uid, "date": {"$gte": week_ago}})
        result.append({
            "user_id": uid, "name": u.get("name"), "picture": u.get("picture"),
            "xp": u.get("xp", 0), "level": u.get("level", 1), "streak": u.get("streak", 0),
            "weekly_completions": hc, "is_me": uid == user["user_id"],
        })
    result.sort(key=lambda x: (-x["weekly_completions"], -x["xp"]))
    for i, r in enumerate(result):
        r["rank"] = i + 1
    return result

# ==================== FITNESS ====================
@api.post("/fitness/log")
async def upsert_fitness(inp: FitnessLog, user=Depends(get_current_user)):
    doc = inp.model_dump()
    doc["user_id"] = user["user_id"]
    doc["updated_at"] = now_utc()
    await db.fitness.update_one(
        {"user_id": user["user_id"], "date": inp.date},
        {"$set": doc, "$setOnInsert": {"created_at": now_utc()}},
        upsert=True,
    )
    return await db.fitness.find_one({"user_id": user["user_id"], "date": inp.date}, {"_id": 0})

@api.get("/fitness/today")
async def fitness_today(user=Depends(get_current_user)):
    d = today_iso()
    doc = await db.fitness.find_one({"user_id": user["user_id"], "date": d}, {"_id": 0})
    return doc or {"user_id": user["user_id"], "date": d, "steps": 0, "calories": 0, "active_minutes": 0, "distance_km": 0}

@api.get("/fitness/history")
async def fitness_history(user=Depends(get_current_user), days: int = 7):
    start = (now_utc().date() - timedelta(days=days - 1)).isoformat()
    cursor = db.fitness.find({"user_id": user["user_id"], "date": {"$gte": start}}, {"_id": 0}).sort("date", 1)
    return await cursor.to_list(500)

# ==================== ANALYTICS ====================
@api.get("/analytics/summary")
async def analytics_summary(user=Depends(get_current_user)):
    uid = user["user_id"]
    total = await db.tasks.count_documents({"owner_id": uid})
    done = await db.tasks.count_documents({"owner_id": uid, "status": "done"})
    todo = await db.tasks.count_documents({"owner_id": uid, "status": "todo"})
    inprog = await db.tasks.count_documents({"owner_id": uid, "status": "in_progress"})

    end = now_utc().date()
    start = end - timedelta(days=6)
    daily = []
    for i in range(7):
        d = start + timedelta(days=i)
        d_start = datetime.combine(d, datetime.min.time(), tzinfo=timezone.utc)
        d_end = d_start + timedelta(days=1)
        c = await db.tasks.count_documents({"owner_id": uid, "status": "done", "completed_at": {"$gte": d_start, "$lt": d_end}})
        daily.append({"date": d.isoformat(), "completed": c, "label": d.strftime("%a")})

    prios = {p: await db.tasks.count_documents({"owner_id": uid, "priority": p}) for p in ["low", "medium", "high", "urgent"]}
    weeks = []
    for w in range(4):
        w_end = end - timedelta(days=w * 7)
        w_start = w_end - timedelta(days=6)
        ws = datetime.combine(w_start, datetime.min.time(), tzinfo=timezone.utc)
        we = datetime.combine(w_end, datetime.max.time(), tzinfo=timezone.utc)
        c = await db.tasks.count_documents({"owner_id": uid, "status": "done", "completed_at": {"$gte": ws, "$lte": we}})
        weeks.append({"label": f"W{4-w}", "completed": c})
    weeks.reverse()

    completion_rate = (done / total * 100) if total > 0 else 0
    return {
        "total": total, "done": done, "todo": todo, "in_progress": inprog,
        "completion_rate": round(completion_rate, 1),
        "daily_completions": daily, "weekly_completions": weeks, "priority_breakdown": prios,
        "streak": user.get("streak", 0), "xp": user.get("xp", 0),
        "level": user.get("level", 1), "badges": user.get("badges", []),
    }

@api.get("/analytics/badges")
async def all_badges(user=Depends(get_current_user)):
    unlocked = set(user.get("badges", []))
    return [{"code": code, "name": name, "description": desc, "unlocked": code in unlocked}
            for code, name, desc, _ in BADGE_DEFS]

# ==================== WEEKLY RECAP ====================
# ==================== AI / PRODUCTIVITY ====================
@api.get("/productivity/score")
async def productivity_score(user=Depends(get_current_user)):
    """Composite score: habits done today (40%) + tasks done today (30%) + streak factor (20%) + fitness (10%)."""
    uid = user["user_id"]
    today = today_iso()
    # Habits
    habits = await db.habits.find({"owner_id": uid, "archived": {"$ne": True}}, {"_id": 0}).to_list(500)
    hab_total = len(habits)
    done_ids = set()
    if habits:
        async for c in db.habit_completions.find({"owner_id": uid, "date": today}, {"_id": 0, "habit_id": 1}):
            done_ids.add(c["habit_id"])
    hab_done = len([h for h in habits if h["habit_id"] in done_ids])
    hab_pct = (hab_done / hab_total) if hab_total else 0

    # Tasks (today or overdue)
    todays_tasks_q = {"owner_id": uid, "due_date": {"$lte": today}, "status": {"$in": ["todo", "in_progress", "done"]}}
    total_t = await db.tasks.count_documents(todays_tasks_q)
    done_t = await db.tasks.count_documents({**todays_tasks_q, "status": "done"})
    task_pct = (done_t / total_t) if total_t else 0

    # Streak factor (caps at 30)
    streak = user.get("streak", 0)
    streak_pct = min(streak / 30, 1)

    # Fitness (steps toward 10k goal)
    fit = await db.fitness.find_one({"user_id": uid, "date": today}, {"_id": 0})
    steps = (fit or {}).get("steps", 0)
    fit_pct = min(steps / 10000, 1)

    score = round(hab_pct * 40 + task_pct * 30 + streak_pct * 20 + fit_pct * 10)

    # Weekly trend
    trend = []
    for i in range(7):
        d = (now_utc().date() - timedelta(days=6 - i)).isoformat()
        d_start = datetime.combine(datetime.strptime(d, "%Y-%m-%d").date(), datetime.min.time(), tzinfo=timezone.utc)
        d_end = d_start + timedelta(days=1)
        hc = await db.habit_completions.count_documents({"owner_id": uid, "date": d})
        tc = await db.tasks.count_documents({"owner_id": uid, "status": "done", "completed_at": {"$gte": d_start, "$lt": d_end}})
        # simplified proxy score
        proxy = min(hc * 15 + tc * 10, 100)
        trend.append({"date": d, "label": datetime.strptime(d, "%Y-%m-%d").strftime("%a"), "score": proxy})

    band = "excellent" if score >= 80 else "strong" if score >= 60 else "steady" if score >= 40 else "warming"
    return {
        "score": score,
        "band": band,
        "components": {
            "habits": {"done": hab_done, "total": hab_total, "pct": round(hab_pct * 100)},
            "tasks": {"done": done_t, "total": total_t, "pct": round(task_pct * 100)},
            "streak": {"days": streak, "pct": round(streak_pct * 100)},
            "fitness": {"steps": steps, "goal": 10000, "pct": round(fit_pct * 100)},
        },
        "trend": trend,
    }

@api.get("/ai/planner")
async def ai_planner(user=Depends(get_current_user)):
    """Smart daily plan: highest-priority tasks, at-risk streak habits, focus block."""
    uid = user["user_id"]
    today = today_iso()

    # Tasks smart-ranked (reuse smart_today logic inline)
    priority_rank = {"urgent": 4, "high": 3, "medium": 2, "low": 1}
    tasks = await db.tasks.find({
        "$or": [{"owner_id": uid}, {"assignee_id": uid}],
        "status": {"$in": ["todo", "in_progress"]},
    }, {"_id": 0}).to_list(500)
    def score_task(t):
        s = priority_rank.get(t.get("priority", "medium"), 2) * 10
        dd = t.get("due_date")
        if dd == today: s += 20
        elif dd and dd < today: s += 30
        elif dd:
            try:
                days = (datetime.strptime(dd, "%Y-%m-%d").date() - now_utc().date()).days
                if 0 < days <= 3: s += 10 - days
            except Exception: pass
        return -s
    tasks.sort(key=score_task)
    top_tasks = tasks[:3]

    # Habits not done today, prioritize the ones with active streak (loss aversion)
    habits = await db.habits.find({"owner_id": uid, "archived": {"$ne": True}}, {"_id": 0}).to_list(500)
    done_ids = {c["habit_id"] async for c in db.habit_completions.find({"owner_id": uid, "date": today}, {"_id": 0, "habit_id": 1})}
    pending = [h for h in habits if h["habit_id"] not in done_ids]
    pending.sort(key=lambda h: -h.get("streak", 0))
    top_habits = pending[:3]

    # Focus block suggestion
    hour = now_utc().hour
    if hour < 10:
        focus = "Deep work block · 9-11 AM. Ship one high-priority task before meetings begin."
    elif hour < 14:
        focus = "Mid-day sprint · 30-minute block. Clear the top task on your list."
    elif hour < 18:
        focus = "Afternoon reset · Complete 1 habit and 1 task to keep momentum high."
    else:
        focus = "Wind-down · Log what you completed, plan tomorrow's top 3."

    return {"top_tasks": top_tasks, "top_habits": top_habits, "focus_suggestion": focus}

@api.get("/ai/recommendations")
async def ai_recommendations(user=Depends(get_current_user)):
    """Rule-based tips (no LLM needed for MVP)."""
    uid = user["user_id"]
    tips = []
    streak = user.get("streak", 0)
    habits_count = await db.habits.count_documents({"owner_id": uid, "archived": {"$ne": True}})
    total_t = await db.tasks.count_documents({"owner_id": uid})
    done_t = await db.tasks.count_documents({"owner_id": uid, "status": "done"})
    completion_rate = (done_t / total_t) if total_t else 0

    if habits_count == 0:
        tips.append({"icon": "checkmark-circle", "title": "Add your first habit", "body": "Start small — one micro-habit tied to an existing routine.", "cta": "Add habit"})
    elif habits_count < 3:
        tips.append({"icon": "add-circle", "title": "Stack another habit", "body": "3-5 daily habits is the sweet spot for compounding progress.", "cta": "Add habit"})

    if streak == 0:
        tips.append({"icon": "flame", "title": "Ignite your streak", "body": "Completing one habit today starts a new streak.", "cta": "Open habits"})
    elif streak >= 3:
        tips.append({"icon": "flame", "title": f"{streak}-day streak — protect it", "body": "Freeze tokens shield your streak on off days.", "cta": "See freezes"})

    if total_t > 0 and completion_rate < 0.4:
        tips.append({"icon": "cut", "title": "Break tasks smaller", "body": "Sub-tasks under 25 minutes get completed 3× more often.", "cta": "Open a task"})

    # Best time
    tips.append({"icon": "time", "title": "Your peak hour", "body": "Users like you complete 40% more work between 9 and 11 AM.", "cta": None})

    return tips[:4]

@api.get("/recap/weekly")
async def weekly_recap(user=Depends(get_current_user)):
    week_start = (now_utc().date() - timedelta(days=6)).isoformat()
    # habit completions this week
    hc = await db.habit_completions.count_documents({"owner_id": user["user_id"], "date": {"$gte": week_start}})
    # tasks done
    ws = datetime.combine((now_utc().date() - timedelta(days=6)), datetime.min.time(), tzinfo=timezone.utc)
    td = await db.tasks.count_documents({"owner_id": user["user_id"], "status": "done", "completed_at": {"$gte": ws}})
    # steps
    fit = await db.fitness.find({"user_id": user["user_id"], "date": {"$gte": week_start}}, {"_id": 0}).to_list(30)
    total_steps = sum(f.get("steps", 0) for f in fit)
    total_cal = sum(f.get("calories", 0) for f in fit)
    # active days
    active_days = len({c["date"] for c in await db.habit_completions.find({"owner_id": user["user_id"], "date": {"$gte": week_start}}, {"_id": 0, "date": 1}).to_list(500)})

    highlights = []
    if hc >= 20: highlights.append("Crushed 20+ habit completions this week 🔥")
    elif hc >= 5: highlights.append(f"Kept momentum with {hc} habit wins")
    if user.get("streak", 0) >= 7: highlights.append(f"{user.get('streak')} day streak — unstoppable")
    if total_steps >= 50000: highlights.append(f"Walked {total_steps:,} steps this week")
    if td >= 5: highlights.append(f"Cleared {td} tasks off the list")
    if not highlights:
        highlights.append("A fresh week — plant seeds today for next week's harvest")

    return {
        "week_start": week_start,
        "habit_completions": hc,
        "tasks_done": td,
        "total_steps": total_steps,
        "total_calories": round(total_cal, 1),
        "active_days": active_days,
        "streak": user.get("streak", 0),
        "xp": user.get("xp", 0),
        "level": user.get("level", 1),
        "highlights": highlights,
    }

# ==================== NOTIFICATIONS (in-app) ====================
@api.get("/notifications")
async def list_notifications(user=Depends(get_current_user)):
    # Notification derived from: friend nudges (comments on your activity), reactions on your activity, group challenge invites
    my_acts = await db.activity.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).limit(20).to_list(20)
    notes = []
    for a in my_acts:
        for c in (a.get("comments") or []):
            if c.get("user_id") != user["user_id"]:
                notes.append({
                    "id": c["comment_id"],
                    "type": "comment",
                    "from": c["user_name"],
                    "text": c["text"],
                    "activity_id": a["activity_id"],
                    "created_at": c["created_at"],
                })
        for emoji, cnt in (a.get("reactions") or {}).items():
            if cnt > 0:
                notes.append({
                    "id": f"rx_{a['activity_id']}_{emoji}",
                    "type": "reaction",
                    "emoji": emoji,
                    "count": cnt,
                    "activity_id": a["activity_id"],
                    "created_at": a["created_at"],
                })
    notes.sort(key=lambda n: n.get("created_at") or "", reverse=True)
    return notes[:30]

# ==================== ROOT ====================
@api.get("/")
async def root():
    return {"app": "Momentum", "status": "ok"}

app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("user_id", unique=True)
    await db.user_sessions.create_index("session_token", unique=True)
    await db.user_sessions.create_index("expires_at", expireAfterSeconds=0)
    await db.tasks.create_index("task_id", unique=True)
    await db.habits.create_index("habit_id", unique=True)
    await db.habits.create_index([("owner_id", 1), ("archived", 1)])
    await db.habit_completions.create_index([("owner_id", 1), ("date", 1)])
    await db.habit_completions.create_index([("habit_id", 1), ("date", 1)], unique=True)
    await db.groups.create_index("group_id", unique=True)
    await db.challenges.create_index("challenge_id", unique=True)
    await db.activity.create_index("activity_id", unique=True)
    await db.activity.create_index([("group_ids", 1), ("created_at", -1)])
    await db.fitness.create_index([("user_id", 1), ("date", 1)], unique=True)
    logger.info("Momentum backend ready")

@app.on_event("shutdown")
async def shutdown():
    client.close()
