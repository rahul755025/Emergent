from fastapi import FastAPI, APIRouter, HTTPException, Header, Depends, Request
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import re
import uuid
import bcrypt
import jwt as pyjwt
import httpx
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone, timedelta, date

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

MONGO_URL = os.environ['MONGO_URL']
DB_NAME = os.environ['DB_NAME']
JWT_SECRET = os.environ.get('JWT_SECRET', 'taskfit-dev-secret-change-me-2026')
JWT_ALG = 'HS256'
JWT_EXP_DAYS = 30

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="TaskFit API")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger("taskfit")

# ==================== HELPERS ====================
def now_utc() -> datetime:
    return datetime.now(timezone.utc)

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

    # Try JWT first
    user_id = decode_jwt(token)
    if user_id:
        user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
        if user:
            return user

    # Try session token (Google OAuth)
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
    priority: str = "medium"   # low, medium, high, urgent
    status: str = "todo"       # todo, in_progress, done
    due_date: Optional[str] = None      # ISO date "YYYY-MM-DD"
    due_time: Optional[str] = None      # "HH:MM"
    tags: List[str] = []
    subtasks: List[SubTask] = []
    checklist: List[ChecklistItem] = []
    recurring: Optional[str] = None     # none, daily, weekly, monthly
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

class GroupJoin(BaseModel):
    group_id: str

class FitnessLog(BaseModel):
    date: str            # YYYY-MM-DD
    steps: int = 0
    calories: float = 0
    active_minutes: int = 0
    distance_km: float = 0

# ==================== AUTH ROUTES ====================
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
        "created_at": now_utc(),
    }
    await db.users.insert_one(user)
    token = make_jwt(user_id)
    user_clean = strip_id({**user, "password_hash": None})
    del user_clean["password_hash"]
    return {"token": token, "user": user_clean}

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
    """Exchange Emergent session_id for a session_token, upsert user, return token+user."""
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
            "user_id": user_id,
            "email": email,
            "name": data.get("name", email.split("@")[0]),
            "picture": data.get("picture"),
            "provider": "google",
            "xp": 0, "level": 1, "streak": 0, "last_active_date": None, "badges": [],
            "created_at": now_utc(),
        })

    session_token = data.get("session_token")
    await db.user_sessions.update_one(
        {"session_token": session_token},
        {
            "$set": {
                "session_token": session_token,
                "user_id": user_id,
                "expires_at": now_utc() + timedelta(days=7),
            },
            "$setOnInsert": {"created_at": now_utc()},
        },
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

# ==================== TASKS ====================
def compute_xp_for_task(task: Dict) -> int:
    base = {"low": 5, "medium": 10, "high": 20, "urgent": 30}.get(task.get("priority", "medium"), 10)
    base += len(task.get("subtasks", [])) * 2
    base += len(task.get("checklist", [])) * 1
    return base

BADGE_DEFS = [
    ("first_step", "First Step", "Complete your first task", lambda u: u["completed_count"] >= 1),
    ("bronze_ten", "Bronze Grinder", "Complete 10 tasks", lambda u: u["completed_count"] >= 10),
    ("silver_fifty", "Silver Executor", "Complete 50 tasks", lambda u: u["completed_count"] >= 50),
    ("gold_hundred", "Gold Machine", "Complete 100 tasks", lambda u: u["completed_count"] >= 100),
    ("streak_3", "On Fire", "3 day streak", lambda u: u["streak"] >= 3),
    ("streak_7", "Week Warrior", "7 day streak", lambda u: u["streak"] >= 7),
    ("streak_30", "Month Master", "30 day streak", lambda u: u["streak"] >= 30),
    ("early_bird", "Early Bird", "Complete a task before 9AM", lambda u: u.get("early_task", False)),
]

async def award_xp_and_badges(user_id: str, xp: int, task: Dict):
    user = await db.users.find_one({"user_id": user_id})
    if not user:
        return
    new_xp = user.get("xp", 0) + xp
    new_level = 1 + new_xp // 100
    today_iso = now_utc().date().isoformat()
    last = user.get("last_active_date")
    streak = user.get("streak", 0)
    if last == today_iso:
        pass
    elif last == (now_utc().date() - timedelta(days=1)).isoformat():
        streak += 1
    else:
        streak = 1

    completed_count = await db.tasks.count_documents({"owner_id": user_id, "status": "done"})
    early = False
    if task.get("completed_at"):
        try:
            ct = task["completed_at"]
            if isinstance(ct, datetime):
                early = ct.hour < 9
        except Exception:
            pass

    ctx = {"completed_count": completed_count, "streak": streak, "early_task": early}
    existing_badges = set(user.get("badges", []))
    new_badges = list(existing_badges)
    for code, _name, _desc, cond in BADGE_DEFS:
        if code not in existing_badges and cond(ctx):
            new_badges.append(code)

    await db.users.update_one({"user_id": user_id}, {"$set": {
        "xp": new_xp,
        "level": new_level,
        "streak": streak,
        "last_active_date": today_iso,
        "badges": new_badges,
    }})

@api.post("/tasks")
async def create_task(inp: TaskCreate, user=Depends(get_current_user)):
    task_id = new_id("tsk")
    doc = inp.model_dump()
    doc["subtasks"] = [s if isinstance(s, dict) else s.model_dump() for s in doc.get("subtasks", [])]
    doc["checklist"] = [c if isinstance(c, dict) else c.model_dump() for c in doc.get("checklist", [])]
    doc.update({
        "task_id": task_id,
        "owner_id": user["user_id"],
        "created_at": now_utc(),
        "updated_at": now_utc(),
        "completed_at": None,
    })
    await db.tasks.insert_one(doc)
    strip_id(doc)
    return doc

@api.get("/tasks")
async def list_tasks(
    user=Depends(get_current_user),
    status: Optional[str] = None,
    group_id: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
):
    q: Dict[str, Any] = {"$or": [{"owner_id": user["user_id"]}, {"assignee_id": user["user_id"]}]}
    if status:
        q["status"] = status
    if group_id:
        q["group_id"] = group_id
    if date_from or date_to:
        dq: Dict[str, Any] = {}
        if date_from:
            dq["$gte"] = date_from
        if date_to:
            dq["$lte"] = date_to
        q["due_date"] = dq
    cursor = db.tasks.find(q, {"_id": 0}).sort("created_at", -1)
    return await cursor.to_list(1000)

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
        await award_xp_and_badges(user["user_id"], awarded_xp, fresh)
        # Handle recurring: create next occurrence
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

# ==================== COMMENTS ====================
@api.post("/tasks/{task_id}/comments")
async def add_comment(task_id: str, inp: CommentCreate, user=Depends(get_current_user)):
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
async def list_comments(task_id: str, user=Depends(get_current_user)):
    cursor = db.comments.find({"task_id": task_id}, {"_id": 0}).sort("created_at", 1)
    return await cursor.to_list(500)

# ==================== GROUPS ====================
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
    if scope == "public":
        q = {"is_public": True}
    else:
        q = {"members": user["user_id"]}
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
    fresh = await db.groups.find_one({"group_id": group_id}, {"_id": 0})
    return fresh

@api.post("/groups/{group_id}/leave")
async def leave_group(group_id: str, user=Depends(get_current_user)):
    await db.groups.update_one({"group_id": group_id}, {"$pull": {"members": user["user_id"]}})
    return {"ok": True}

@api.get("/groups/{group_id}")
async def get_group(group_id: str, user=Depends(get_current_user)):
    grp = await db.groups.find_one({"group_id": group_id}, {"_id": 0})
    if not grp:
        raise HTTPException(404, "Not found")
    # attach member details
    members = await db.users.find({"user_id": {"$in": grp.get("members", [])}}, {"_id": 0, "password_hash": 0}).to_list(500)
    grp["member_details"] = members
    return grp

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
    fresh = await db.fitness.find_one({"user_id": user["user_id"], "date": inp.date}, {"_id": 0})
    return fresh

@api.get("/fitness/today")
async def fitness_today(user=Depends(get_current_user)):
    d = now_utc().date().isoformat()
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

    # last 7 days completions
    end = now_utc().date()
    start = end - timedelta(days=6)
    daily = []
    for i in range(7):
        d = start + timedelta(days=i)
        d_start = datetime.combine(d, datetime.min.time(), tzinfo=timezone.utc)
        d_end = d_start + timedelta(days=1)
        c = await db.tasks.count_documents({
            "owner_id": uid,
            "status": "done",
            "completed_at": {"$gte": d_start, "$lt": d_end},
        })
        daily.append({"date": d.isoformat(), "completed": c, "label": d.strftime("%a")})

    # priority breakdown
    prios = {}
    for p in ["low", "medium", "high", "urgent"]:
        prios[p] = await db.tasks.count_documents({"owner_id": uid, "priority": p})

    # monthly (last 4 weeks)
    weeks = []
    for w in range(4):
        w_end = end - timedelta(days=w * 7)
        w_start = w_end - timedelta(days=6)
        ws = datetime.combine(w_start, datetime.min.time(), tzinfo=timezone.utc)
        we = datetime.combine(w_end, datetime.max.time(), tzinfo=timezone.utc)
        c = await db.tasks.count_documents({
            "owner_id": uid, "status": "done",
            "completed_at": {"$gte": ws, "$lte": we},
        })
        weeks.append({"label": f"W{4-w}", "completed": c})
    weeks.reverse()

    # suggestion
    suggestion = "You're crushing it! Keep the streak alive."
    completion_rate = (done / total * 100) if total > 0 else 0
    if total == 0:
        suggestion = "Start by creating your first task — small wins compound."
    elif completion_rate < 30:
        suggestion = "Break large tasks into subtasks. Small wins build momentum."
    elif completion_rate < 60:
        suggestion = "You're getting there. Focus on completing high-priority tasks first."
    elif user.get("streak", 0) < 3:
        suggestion = "Try to complete at least one task daily to build a streak."

    return {
        "total": total,
        "done": done,
        "todo": todo,
        "in_progress": inprog,
        "completion_rate": round(completion_rate, 1),
        "daily_completions": daily,
        "weekly_completions": weeks,
        "priority_breakdown": prios,
        "streak": user.get("streak", 0),
        "xp": user.get("xp", 0),
        "level": user.get("level", 1),
        "badges": user.get("badges", []),
        "suggestion": suggestion,
    }

@api.get("/analytics/badges")
async def all_badges(user=Depends(get_current_user)):
    unlocked = set(user.get("badges", []))
    return [
        {"code": code, "name": name, "description": desc, "unlocked": code in unlocked}
        for code, name, desc, _ in BADGE_DEFS
    ]

# ==================== SMART SUGGESTIONS ====================
@api.get("/tasks/smart/today")
async def smart_today(user=Depends(get_current_user)):
    """Return smart-prioritized top tasks for today based on priority and due date."""
    today = now_utc().date().isoformat()
    priority_rank = {"urgent": 4, "high": 3, "medium": 2, "low": 1}
    tasks = await db.tasks.find({
        "$or": [{"owner_id": user["user_id"]}, {"assignee_id": user["user_id"]}],
        "status": {"$in": ["todo", "in_progress"]},
    }, {"_id": 0}).to_list(500)

    def score(t):
        s = priority_rank.get(t.get("priority", "medium"), 2) * 10
        dd = t.get("due_date")
        if dd == today:
            s += 20
        elif dd and dd < today:
            s += 30  # overdue = highest
        elif dd:
            try:
                days = (datetime.strptime(dd, "%Y-%m-%d").date() - now_utc().date()).days
                if 0 < days <= 3:
                    s += 10 - days
            except Exception:
                pass
        return -s  # smaller = higher priority

    tasks.sort(key=score)
    return tasks[:5]

# ==================== ROOT ====================
@api.get("/")
async def root():
    return {"app": "TaskFit", "status": "ok"}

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
    await db.tasks.create_index([("owner_id", 1), ("status", 1)])
    await db.groups.create_index("group_id", unique=True)
    await db.fitness.create_index([("user_id", 1), ("date", 1)], unique=True)
    logger.info("TaskFit backend ready")

@app.on_event("shutdown")
async def shutdown():
    client.close()
