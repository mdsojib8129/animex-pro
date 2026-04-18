from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import uuid
import logging
import asyncio
from datetime import datetime, timezone, timedelta
from typing import List, Optional

import bcrypt
import jwt
import httpx
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr

# ----------------- Config -----------------
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_MINUTES = 60 * 24 * 7  # 7 days for mobile convenience

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="AnimeX Pro API")
api_router = APIRouter(prefix="/api")
security = HTTPBearer(auto_error=False)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger("animex")

# ----------------- Helpers -----------------
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False

def get_jwt_secret() -> str:
    return os.environ["JWT_SECRET"]

def create_access_token(user_id: str, email: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "role": role,
        "type": "access",
        "exp": datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_MINUTES),
    }
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)

async def get_current_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> dict:
    token = None
    if credentials and credentials.scheme.lower() == "bearer":
        token = credentials.credentials
    if not token:
        token = request.cookies.get("access_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, get_jwt_secret(), algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

async def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user

# ----------------- Models -----------------
class RegisterReq(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str = Field(min_length=1)

class LoginReq(BaseModel):
    email: EmailStr
    password: str

class Episode(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    number: int
    title: str
    duration: int = 0  # seconds
    video_url: str
    subtitle_url: Optional[str] = None  # .vtt URL
    thumbnail: Optional[str] = None

class AnimeCreate(BaseModel):
    title: str
    description: str
    banner: str
    poster: str
    categories: List[str] = []
    rating: float = 0.0
    year: int = 2024
    status: str = "ongoing"  # ongoing, completed
    trending: bool = False
    popular: bool = False
    latest: bool = False
    episodes: List[Episode] = []

class HistoryUpdate(BaseModel):
    anime_id: str
    episode_id: str
    progress: float  # 0-1
    duration: int = 0

class FavoriteReq(BaseModel):
    anime_id: str

class PushTokenReq(BaseModel):
    token: str
    platform: str = "android"

class BroadcastReq(BaseModel):
    title: str
    body: str
    anime_id: Optional[str] = None

# ----------------- Auth Endpoints -----------------
@api_router.post("/auth/register")
async def register(body: RegisterReq, response: Response):
    email = body.email.lower().strip()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = str(uuid.uuid4())
    doc = {
        "id": user_id,
        "email": email,
        "name": body.name,
        "password_hash": hash_password(body.password),
        "role": "user",
        "avatar": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(doc)
    token = create_access_token(user_id, email, "user")
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {"id": user_id, "email": email, "name": body.name, "role": "user", "avatar": None},
    }

MAX_LOGIN_ATTEMPTS = 5
LOCKOUT_MINUTES = 15

async def _check_lockout(identifier: str):
    rec = await db.login_attempts.find_one({"identifier": identifier})
    if rec and rec.get("count", 0) >= MAX_LOGIN_ATTEMPTS:
        locked_until = rec.get("locked_until")
        if locked_until:
            try:
                lu = datetime.fromisoformat(locked_until)
                if datetime.now(timezone.utc) < lu:
                    raise HTTPException(
                        status_code=429,
                        detail="Too many failed attempts. Please try again later.",
                    )
                else:
                    await db.login_attempts.delete_one({"identifier": identifier})
            except ValueError:
                await db.login_attempts.delete_one({"identifier": identifier})

async def _record_failed_login(identifier: str):
    rec = await db.login_attempts.find_one({"identifier": identifier})
    count = (rec.get("count", 0) if rec else 0) + 1
    update = {"identifier": identifier, "count": count, "updated_at": datetime.now(timezone.utc).isoformat()}
    if count >= MAX_LOGIN_ATTEMPTS:
        update["locked_until"] = (
            datetime.now(timezone.utc) + timedelta(minutes=LOCKOUT_MINUTES)
        ).isoformat()
    await db.login_attempts.update_one(
        {"identifier": identifier}, {"$set": update}, upsert=True
    )

@api_router.post("/auth/login")
async def login(body: LoginReq, request: Request, response: Response):
    email = body.email.lower().strip()
    # Use email-only as identifier so lockout survives load-balanced client IPs
    identifier = f"email:{email}"
    await _check_lockout(identifier)
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(body.password, user["password_hash"]):
        await _record_failed_login(identifier)
        raise HTTPException(status_code=401, detail="Invalid email or password")
    # Clear attempts on success
    await db.login_attempts.delete_one({"identifier": identifier})
    token = create_access_token(user["id"], email, user.get("role", "user"))
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user["id"],
            "email": user["email"],
            "name": user["name"],
            "role": user.get("role", "user"),
            "avatar": user.get("avatar"),
        },
    }

@api_router.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return user

@api_router.post("/auth/logout")
async def logout():
    return {"ok": True}

# ----------------- Anime Endpoints -----------------
def _clean_anime(a: dict) -> dict:
    a.pop("_id", None)
    return a

@api_router.get("/anime/trending")
async def get_trending(skip: int = 0, limit: int = 20):
    items = await db.anime.find({"trending": True}, {"_id": 0}).skip(skip).limit(limit).to_list(limit)
    return items

@api_router.get("/anime/popular")
async def get_popular(skip: int = 0, limit: int = 20):
    items = await db.anime.find({"popular": True}, {"_id": 0}).skip(skip).limit(limit).to_list(limit)
    return items

@api_router.get("/anime/latest")
async def get_latest(skip: int = 0, limit: int = 20):
    items = await db.anime.find({"latest": True}, {"_id": 0}).skip(skip).limit(limit).to_list(limit)
    return items

@api_router.get("/anime/all")
async def get_all(skip: int = 0, limit: int = 20, sort: str = "rating"):
    # sort: rating | year | title
    sort_field = "rating" if sort not in ("rating", "year", "title") else sort
    direction = -1 if sort_field in ("rating", "year") else 1
    items = (
        await db.anime.find({}, {"_id": 0})
        .sort(sort_field, direction)
        .skip(skip)
        .limit(limit)
        .to_list(limit)
    )
    total = await db.anime.count_documents({})
    return {"items": items, "total": total, "skip": skip, "limit": limit}

@api_router.get("/anime/categories")
async def get_categories():
    return ["Action", "Romance", "Comedy", "Adventure", "Fantasy", "Sci-Fi", "Drama"]

@api_router.get("/anime/category/{category}")
async def get_by_category(category: str, skip: int = 0, limit: int = 20):
    items = (
        await db.anime.find({"categories": category}, {"_id": 0})
        .skip(skip)
        .limit(limit)
        .to_list(limit)
    )
    total = await db.anime.count_documents({"categories": category})
    return {"items": items, "total": total, "skip": skip, "limit": limit}

@api_router.get("/anime/search")
async def search_anime(q: str = ""):
    if not q or len(q) < 1:
        return []
    items = await db.anime.find(
        {"title": {"$regex": q, "$options": "i"}},
        {"_id": 0},
    ).limit(20).to_list(20)
    return items

@api_router.get("/anime/{anime_id}")
async def get_anime(anime_id: str):
    item = await db.anime.find_one({"id": anime_id}, {"_id": 0})
    if not item:
        raise HTTPException(status_code=404, detail="Anime not found")
    return item

# ----------------- Favorites -----------------
@api_router.get("/favorites")
async def list_favorites(user: dict = Depends(get_current_user)):
    favs = await db.favorites.find({"user_id": user["id"]}, {"_id": 0}).to_list(200)
    anime_ids = [f["anime_id"] for f in favs]
    animes = await db.anime.find({"id": {"$in": anime_ids}}, {"_id": 0}).to_list(200)
    return animes

@api_router.post("/favorites")
async def add_favorite(body: FavoriteReq, user: dict = Depends(get_current_user)):
    existing = await db.favorites.find_one({"user_id": user["id"], "anime_id": body.anime_id})
    if existing:
        return {"ok": True, "already": True}
    await db.favorites.insert_one({
        "user_id": user["id"],
        "anime_id": body.anime_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    return {"ok": True}

@api_router.delete("/favorites/{anime_id}")
async def remove_favorite(anime_id: str, user: dict = Depends(get_current_user)):
    await db.favorites.delete_one({"user_id": user["id"], "anime_id": anime_id})
    return {"ok": True}

@api_router.get("/favorites/check/{anime_id}")
async def check_favorite(anime_id: str, user: dict = Depends(get_current_user)):
    existing = await db.favorites.find_one({"user_id": user["id"], "anime_id": anime_id})
    return {"favorited": existing is not None}

# ----------------- Watch History -----------------
@api_router.post("/history")
async def update_history(body: HistoryUpdate, user: dict = Depends(get_current_user)):
    await db.history.update_one(
        {"user_id": user["id"], "anime_id": body.anime_id, "episode_id": body.episode_id},
        {"$set": {
            "user_id": user["id"],
            "anime_id": body.anime_id,
            "episode_id": body.episode_id,
            "progress": body.progress,
            "duration": body.duration,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }},
        upsert=True,
    )
    return {"ok": True}

@api_router.get("/history/continue")
async def continue_watching(user: dict = Depends(get_current_user)):
    # Latest watched episodes, one per anime, progress < 0.95
    cursor = db.history.find(
        {"user_id": user["id"], "progress": {"$lt": 0.95}},
        {"_id": 0},
    ).sort("updated_at", -1).limit(30)
    rows = await cursor.to_list(30)
    seen_anime = set()
    results = []
    for row in rows:
        if row["anime_id"] in seen_anime:
            continue
        seen_anime.add(row["anime_id"])
        anime = await db.anime.find_one({"id": row["anime_id"]}, {"_id": 0})
        if anime:
            results.append({
                "anime": anime,
                "episode_id": row["episode_id"],
                "progress": row["progress"],
                "duration": row["duration"],
                "updated_at": row["updated_at"],
            })
        if len(results) >= 10:
            break
    return results

# ----------------- Admin -----------------
@api_router.post("/admin/anime")
async def admin_create_anime(body: AnimeCreate, admin: dict = Depends(require_admin)):
    anime_id = str(uuid.uuid4())
    doc = body.model_dump()
    doc["id"] = anime_id
    doc["created_at"] = datetime.now(timezone.utc).isoformat()
    await db.anime.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api_router.put("/admin/anime/{anime_id}")
async def admin_update_anime(anime_id: str, body: AnimeCreate, admin: dict = Depends(require_admin)):
    doc = body.model_dump()
    await db.anime.update_one({"id": anime_id}, {"$set": doc})
    updated = await db.anime.find_one({"id": anime_id}, {"_id": 0})
    if not updated:
        raise HTTPException(status_code=404, detail="Anime not found")
    return updated

@api_router.delete("/admin/anime/{anime_id}")
async def admin_delete_anime(anime_id: str, admin: dict = Depends(require_admin)):
    res = await db.anime.delete_one({"id": anime_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Anime not found")
    return {"ok": True}

@api_router.get("/admin/anime")
async def admin_list_anime(admin: dict = Depends(require_admin)):
    items = await db.anime.find({}, {"_id": 0}).to_list(500)
    return items

@api_router.get("/admin/stats")
async def admin_stats(admin: dict = Depends(require_admin)):
    return {
        "users": await db.users.count_documents({}),
        "anime": await db.anime.count_documents({}),
        "favorites": await db.favorites.count_documents({}),
        "history_entries": await db.history.count_documents({}),
    }

# ----------------- Push Notifications -----------------
EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"

@api_router.post("/push/register")
async def register_push_token(body: PushTokenReq, user: dict = Depends(get_current_user)):
    await db.push_tokens.update_one(
        {"token": body.token},
        {"$set": {
            "token": body.token,
            "user_id": user["id"],
            "platform": body.platform,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }},
        upsert=True,
    )
    return {"ok": True}

@api_router.post("/push/unregister")
async def unregister_push_token(body: PushTokenReq, user: dict = Depends(get_current_user)):
    await db.push_tokens.delete_one({"token": body.token, "user_id": user["id"]})
    return {"ok": True}

@api_router.post("/push/test")
async def send_test_push(user: dict = Depends(get_current_user)):
    """Send a test notification to the current user's devices."""
    tokens = await db.push_tokens.find({"user_id": user["id"]}, {"_id": 0, "token": 1}).to_list(50)
    if not tokens:
        raise HTTPException(status_code=404, detail="No push tokens registered")
    messages = [
        {
            "to": t["token"],
            "sound": "default",
            "title": "AnimeX Pro",
            "body": "Test notification — push notifications are working!",
            "data": {"type": "test"},
        }
        for t in tokens
    ]
    try:
        async with httpx.AsyncClient(timeout=10) as http_client:
            r = await http_client.post(EXPO_PUSH_URL, json=messages)
            return {"ok": True, "sent": len(messages), "response": r.json()}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Push failed: {e}")

@api_router.post("/admin/push/broadcast")
async def admin_broadcast(body: BroadcastReq, admin: dict = Depends(require_admin)):
    """Admin broadcast — notify all users about new episodes."""
    tokens = await db.push_tokens.find({}, {"_id": 0, "token": 1}).to_list(5000)
    if not tokens:
        return {"ok": True, "sent": 0}
    messages = [
        {
            "to": t["token"],
            "sound": "default",
            "title": body.title,
            "body": body.body,
            "data": {"type": "new_episode", "anime_id": body.anime_id or ""},
        }
        for t in tokens
    ]
    # Send in batches of 100 (Expo limit)
    sent = 0
    try:
        async with httpx.AsyncClient(timeout=15) as http_client:
            for i in range(0, len(messages), 100):
                batch = messages[i : i + 100]
                await http_client.post(EXPO_PUSH_URL, json=batch)
                sent += len(batch)
    except Exception as e:
        logger.warning("Broadcast partial failure: %s", e)
    return {"ok": True, "sent": sent}

# ----------------- Root -----------------
@api_router.get("/")
async def root():
    return {"message": "AnimeX Pro API", "status": "ok"}

app.include_router(api_router)

# ----------------- CORS -----------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ----------------- Seed -----------------
SAMPLE_VIDEOS = [
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/SubaruOutbackOnStreetAndDirt.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
]

JIKAN_GENRE_MAP = {
    "Action": "Action",
    "Adventure": "Adventure",
    "Comedy": "Comedy",
    "Romance": "Romance",
    "Fantasy": "Fantasy",
    "Sci-Fi": "Sci-Fi",
    "Drama": "Drama",
}

FALLBACK_ANIME = [
    {
        "title": "Shadow Samurai Chronicles",
        "description": "A lone samurai wanders a neon-lit post-apocalyptic Japan, seeking the truth behind his clan's destruction.",
        "banner": "https://images.unsplash.com/photo-1766285511125-cc64f94347d0?crop=entropy&cs=srgb&fm=jpg&w=1200&q=80",
        "poster": "https://images.unsplash.com/photo-1746960854615-d99ee8e55b96?crop=entropy&cs=srgb&fm=jpg&w=600&q=80",
        "categories": ["Action", "Adventure"], "rating": 9.1, "year": 2024, "status": "ongoing",
        "trending": True, "popular": True, "latest": True,
    },
    {
        "title": "Neon Void Runners",
        "description": "In 2099 Neo-Tokyo, elite hackers known as Void Runners battle a rogue AI across cyberspace.",
        "banner": "https://images.unsplash.com/photo-1641650265007-b2db704cd9f3?crop=entropy&cs=srgb&fm=jpg&w=1200&q=80",
        "poster": "https://images.unsplash.com/photo-1641650265007-b2db704cd9f3?crop=entropy&cs=srgb&fm=jpg&w=600&q=80",
        "categories": ["Sci-Fi", "Action"], "rating": 8.7, "year": 2024, "status": "ongoing",
        "trending": True, "popular": True, "latest": True,
    },
    {
        "title": "Whispers of the Violet Forest",
        "description": "A girl banished to a mystical forest discovers ancient spirits guarding a forgotten kingdom.",
        "banner": "https://images.unsplash.com/photo-1770034285769-4a5a3f410346?crop=entropy&cs=srgb&fm=jpg&w=1200&q=80",
        "poster": "https://images.unsplash.com/photo-1770034285769-4a5a3f410346?crop=entropy&cs=srgb&fm=jpg&w=600&q=80",
        "categories": ["Fantasy", "Adventure"], "rating": 8.9, "year": 2023, "status": "completed",
        "trending": True, "popular": True, "latest": False,
    },
    {
        "title": "Midnight Cafe Stories",
        "description": "Every night at the Midnight Cafe, lost souls find the one person who can change their lives forever.",
        "banner": "https://images.unsplash.com/photo-1547355253-ff0740f6e8c1?crop=entropy&cs=srgb&fm=jpg&w=1200&q=80",
        "poster": "https://images.unsplash.com/photo-1547355253-ff0740f6e8c1?crop=entropy&cs=srgb&fm=jpg&w=600&q=80",
        "categories": ["Romance", "Drama"], "rating": 8.3, "year": 2024, "status": "ongoing",
        "trending": False, "popular": True, "latest": True,
    },
    {
        "title": "Crimson Academy",
        "description": "Students with hidden powers compete in a deadly academy tournament to claim the Crimson Crown.",
        "banner": "https://images.unsplash.com/photo-1641298583600-7d6ad2098298?crop=entropy&cs=srgb&fm=jpg&w=1200&q=80",
        "poster": "https://images.unsplash.com/photo-1641298583600-7d6ad2098298?crop=entropy&cs=srgb&fm=jpg&w=600&q=80",
        "categories": ["Action", "Fantasy"], "rating": 8.5, "year": 2024, "status": "ongoing",
        "trending": True, "popular": True, "latest": True,
    },
    {
        "title": "Tokyo Laugh Riot",
        "description": "A comedy troupe of misfit high schoolers accidentally becomes Tokyo's most beloved internet sensation.",
        "banner": "https://images.unsplash.com/photo-1542931287-023b922fa89b?crop=entropy&cs=srgb&fm=jpg&w=1200&q=80",
        "poster": "https://images.unsplash.com/photo-1542931287-023b922fa89b?crop=entropy&cs=srgb&fm=jpg&w=600&q=80",
        "categories": ["Comedy", "Romance"], "rating": 7.9, "year": 2023, "status": "completed",
        "trending": False, "popular": True, "latest": False,
    },
    {
        "title": "Skyforged Legends",
        "description": "A young blacksmith forges a legendary blade that binds her fate to an ancient dragon rider.",
        "banner": "https://images.unsplash.com/photo-1519125323398-675f0ddb6308?crop=entropy&cs=srgb&fm=jpg&w=1200&q=80",
        "poster": "https://images.unsplash.com/photo-1519125323398-675f0ddb6308?crop=entropy&cs=srgb&fm=jpg&w=600&q=80",
        "categories": ["Fantasy", "Adventure"], "rating": 9.0, "year": 2024, "status": "ongoing",
        "trending": True, "popular": True, "latest": True,
    },
    {
        "title": "Stellar Academy",
        "description": "At a galactic academy for starship pilots, three rivals must unite to stop an interdimensional invasion.",
        "banner": "https://images.unsplash.com/photo-1462332420958-a05d1e002413?crop=entropy&cs=srgb&fm=jpg&w=1200&q=80",
        "poster": "https://images.unsplash.com/photo-1462332420958-a05d1e002413?crop=entropy&cs=srgb&fm=jpg&w=600&q=80",
        "categories": ["Sci-Fi", "Adventure"], "rating": 8.4, "year": 2024, "status": "ongoing",
        "trending": False, "popular": True, "latest": True,
    },
    {
        "title": "Hearts Under Sakura",
        "description": "Two childhood friends navigate first love during a magical spring beneath Kyoto's sakura blossoms.",
        "banner": "https://images.unsplash.com/photo-1522383225653-ed111181a951?crop=entropy&cs=srgb&fm=jpg&w=1200&q=80",
        "poster": "https://images.unsplash.com/photo-1522383225653-ed111181a951?crop=entropy&cs=srgb&fm=jpg&w=600&q=80",
        "categories": ["Romance", "Drama"], "rating": 8.2, "year": 2023, "status": "completed",
        "trending": False, "popular": True, "latest": False,
    },
    {
        "title": "Ghost of Kamakura",
        "description": "A teenage exorcist teams up with a ghost warrior to hunt malevolent spirits in modern Kamakura.",
        "banner": "https://images.unsplash.com/photo-1526779259212-939e64788e3c?crop=entropy&cs=srgb&fm=jpg&w=1200&q=80",
        "poster": "https://images.unsplash.com/photo-1526779259212-939e64788e3c?crop=entropy&cs=srgb&fm=jpg&w=600&q=80",
        "categories": ["Action", "Fantasy"], "rating": 8.8, "year": 2024, "status": "ongoing",
        "trending": True, "popular": True, "latest": True,
    },
    {
        "title": "Starlit Choir",
        "description": "A shy girl joins her high-school pop idol group and discovers her voice can literally heal hearts.",
        "banner": "https://images.unsplash.com/photo-1520975916090-3105956dac38?crop=entropy&cs=srgb&fm=jpg&w=1200&q=80",
        "poster": "https://images.unsplash.com/photo-1520975916090-3105956dac38?crop=entropy&cs=srgb&fm=jpg&w=600&q=80",
        "categories": ["Romance", "Comedy"], "rating": 7.8, "year": 2024, "status": "ongoing",
        "trending": False, "popular": False, "latest": True,
    },
    {
        "title": "Dragon's Resolve",
        "description": "A clan of dragon riders faces extinction as an ancient rival returns from the sea.",
        "banner": "https://images.unsplash.com/photo-1506744038136-46273834b3fb?crop=entropy&cs=srgb&fm=jpg&w=1200&q=80",
        "poster": "https://images.unsplash.com/photo-1506744038136-46273834b3fb?crop=entropy&cs=srgb&fm=jpg&w=600&q=80",
        "categories": ["Action", "Fantasy", "Adventure"], "rating": 9.2, "year": 2024, "status": "ongoing",
        "trending": True, "popular": True, "latest": True,
    },
]

def _make_episodes(n: int = 6) -> List[dict]:
    eps = []
    for i in range(1, n + 1):
        eps.append({
            "id": str(uuid.uuid4()),
            "number": i,
            "title": f"Episode {i}",
            "duration": 600 + (i * 30),
            "video_url": SAMPLE_VIDEOS[(i - 1) % len(SAMPLE_VIDEOS)],
            "subtitle_url": None,
            "thumbnail": None,
        })
    return eps

async def seed_admin():
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@animex.pro").lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    existing = await db.users.find_one({"email": admin_email})
    if existing is None:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": admin_email,
            "name": "AnimeX Admin",
            "password_hash": hash_password(admin_password),
            "role": "admin",
            "avatar": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info("Seeded admin user: %s", admin_email)
    elif not verify_password(admin_password, existing["password_hash"]):
        await db.users.update_one(
            {"email": admin_email},
            {"$set": {"password_hash": hash_password(admin_password), "role": "admin"}},
        )
        logger.info("Updated admin password")

async def seed_anime():
    count = await db.anime.count_documents({})
    if count >= 100:
        logger.info("Anime already seeded (%d docs)", count)
        return

    # Try Jikan API for real anime data — fetch 5 pages (≈125 anime)
    docs = []
    try:
        async with httpx.AsyncClient(timeout=12.0) as http_client:
            for page in range(1, 6):
                r = await http_client.get(
                    f"https://api.jikan.moe/v4/top/anime?limit=25&page={page}"
                )
                if r.status_code != 200:
                    break
                data = r.json().get("data", [])
                for idx, a in enumerate(data):
                    title = a.get("title_english") or a.get("title") or "Untitled"
                    synopsis = a.get("synopsis") or "An exciting anime adventure."
                    images = a.get("images", {}).get("jpg", {})
                    poster = images.get("large_image_url") or images.get("image_url")
                    if not poster:
                        continue
                    genres = [g.get("name") for g in a.get("genres", []) if g.get("name")]
                    mapped = []
                    for g in genres:
                        if g in JIKAN_GENRE_MAP:
                            mapped.append(JIKAN_GENRE_MAP[g])
                    if not mapped:
                        mapped = ["Action"]
                    year = a.get("year") or 2024
                    score = a.get("score") or 8.0
                    total = idx + (page - 1) * 25
                    doc = {
                        "id": str(uuid.uuid4()),
                        "title": title,
                        "description": synopsis[:500],
                        "banner": poster,
                        "poster": poster,
                        "categories": mapped[:3],
                        "rating": float(score),
                        "year": int(year),
                        "status": a.get("status", "ongoing").lower().replace(" ", "_"),
                        "trending": total < 15,
                        "popular": total < 50,
                        "latest": total >= 10,
                        "episodes": _make_episodes(8),
                        "created_at": datetime.now(timezone.utc).isoformat(),
                    }
                    docs.append(doc)
                await asyncio.sleep(1.1)  # Jikan rate limit ~3 req/sec
    except Exception as e:
        logger.warning("Jikan seed failed, using fallback: %s", e)
        docs = []

    if not docs:
        for item in FALLBACK_ANIME:
            d = dict(item)
            d["id"] = str(uuid.uuid4())
            d["episodes"] = _make_episodes(6)
            d["created_at"] = datetime.now(timezone.utc).isoformat()
            docs.append(d)

    if docs:
        # Clear old seed to avoid duplicate titles conflict
        if count > 0 and count < 100:
            await db.anime.delete_many({})
        await db.anime.insert_many(docs)
        logger.info("Seeded %d anime", len(docs))

async def ensure_indexes():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.anime.create_index("id", unique=True)
    await db.anime.create_index("title")
    await db.anime.create_index("categories")
    await db.favorites.create_index([("user_id", 1), ("anime_id", 1)], unique=True)
    await db.history.create_index([("user_id", 1), ("anime_id", 1), ("episode_id", 1)], unique=True)
    await db.login_attempts.create_index("identifier", unique=True)

async def write_test_credentials():
    memory_dir = Path("/app/memory")
    memory_dir.mkdir(exist_ok=True)
    content = f"""# AnimeX Pro - Test Credentials

## Admin Account
- Email: {os.environ.get("ADMIN_EMAIL", "admin@animex.pro")}
- Password: {os.environ.get("ADMIN_PASSWORD", "admin123")}
- Role: admin

## Test User Account (create via /api/auth/register if needed)
- Email: testuser@animex.pro
- Password: testpass123
- Role: user

## Auth Endpoints
- POST /api/auth/register  -> returns {{ access_token, user }}
- POST /api/auth/login     -> returns {{ access_token, user }}
- GET  /api/auth/me        (Bearer token)
- POST /api/auth/logout

## Notes
- Mobile app uses Authorization: Bearer <token> header (token stored in AsyncStorage).
"""
    (memory_dir / "test_credentials.md").write_text(content)

@app.on_event("startup")
async def startup():
    await ensure_indexes()
    await seed_admin()
    await seed_anime()
    await write_test_credentials()
    logger.info("Startup complete")

@app.on_event("shutdown")
async def shutdown():
    client.close()
