"""Demo-grade accounts: PBKDF2-hashed passwords and opaque session cookies.

Good enough for a local demo; there is no email verification or password reset.
"""
import hashlib
import os
import hmac
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Cookie, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator

from .db import connect, now_iso

SESSION_COOKIE = "fl_session"
DEMO_EMAIL = "demo@faultlens.local"
DEMO_NAME = "Demo user"
SESSION_DAYS = 7
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
# PBKDF2 rather than scrypt: macOS's system Python is built without hashlib.scrypt.
PBKDF2_ITERATIONS = 600_000

router = APIRouter(prefix="/auth", tags=["auth"])


class SignupRequest(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    email: str = Field(max_length=200)
    password: str = Field(min_length=8, max_length=200)

    @field_validator("email")
    @classmethod
    def valid_email(cls, v: str) -> str:
        v = v.strip().lower()
        if not EMAIL_RE.match(v):
            raise ValueError("Enter a valid email address.")
        return v

    @field_validator("name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Enter your name.")
        return v


class LoginRequest(BaseModel):
    email: str
    password: str


class User(BaseModel):
    id: int
    name: str
    email: str
    # The shared demo account sees the sample fleet and alerts; real accounts start empty.
    demo: bool = False


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, iterations, salt_hex, digest_hex = stored.split("$")
        digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), int(iterations))
    except ValueError:
        return False
    return hmac.compare_digest(digest.hex(), digest_hex)


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _is_https(request: Request) -> bool:
    # FAULTLENS_SECURE_COOKIES=1 forces Secure cookies (the Next.js dev proxy does not forward the
    # original scheme); otherwise trust X-Forwarded-Proto or the request's own scheme.
    if os.getenv("FAULTLENS_SECURE_COOKIES", "").strip() == "1":
        return True
    proto = request.headers.get("x-forwarded-proto", request.url.scheme)
    return proto.split(",")[0].strip() == "https"


def _start_session(request: Request, response: Response, user_id: int) -> None:
    token = secrets.token_urlsafe(32)
    expires = datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)
    with connect() as conn:
        conn.execute("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
                     (_token_hash(token), user_id, now_iso(), expires.isoformat(timespec="seconds")))
    response.set_cookie(SESSION_COOKIE, token, max_age=SESSION_DAYS * 86400,
                        httponly=True, samesite="lax", path="/", secure=_is_https(request))


def current_user(fl_session: Optional[str] = Cookie(default=None)) -> Optional[User]:
    """FastAPI dependency: the signed-in user, or None."""
    if not fl_session:
        return None
    with connect() as conn:
        row = conn.execute(
            "SELECT u.id, u.name, u.email, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?",
            (_token_hash(fl_session),),
        ).fetchone()
    if row is None or datetime.fromisoformat(row["expires_at"]) < datetime.now(timezone.utc):
        return None
    return User(id=row["id"], name=row["name"], email=row["email"], demo=row["email"] == DEMO_EMAIL)


def require_user(fl_session: Optional[str] = Cookie(default=None)) -> User:
    user = current_user(fl_session)
    if user is None:
        raise HTTPException(status_code=401, detail="Sign in to see your saved predictions.")
    return user


@router.post("/signup", response_model=User, status_code=201)
def signup(body: SignupRequest, request: Request, response: Response):
    with connect() as conn:
        if body.email == DEMO_EMAIL or conn.execute("SELECT 1 FROM users WHERE email = ?", (body.email,)).fetchone():
            raise HTTPException(status_code=409, detail="An account with this email already exists. Sign in instead.")
        cur = conn.execute("INSERT INTO users (email, name, password_hash, created_at) VALUES (?, ?, ?, ?)",
                           (body.email, body.name, hash_password(body.password), now_iso()))
        user_id = int(cur.lastrowid)
    _start_session(request, response, user_id)
    return User(id=user_id, name=body.name, email=body.email)


@router.post("/login", response_model=User)
def login(body: LoginRequest, request: Request, response: Response):
    with connect() as conn:
        row = conn.execute("SELECT id, name, email, password_hash FROM users WHERE email = ?",
                           (body.email.strip().lower(),)).fetchone()
    if row is None or not verify_password(body.password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Email or password is incorrect.")
    _start_session(request, response, row["id"])
    return User(id=row["id"], name=row["name"], email=row["email"], demo=row["email"] == DEMO_EMAIL)


@router.post("/demo", response_model=User)
def demo(request: Request, response: Response):
    """One-click sign-in to a shared local demo account, for live demos.

    The account's password is random and never shown, so the only way in is this endpoint.
    Turn it off with FAULTLENS_DEMO_LOGIN=0.
    """
    if os.getenv("FAULTLENS_DEMO_LOGIN", "1").strip() == "0":
        raise HTTPException(status_code=404, detail="The demo account is turned off.")
    with connect() as conn:
        row = conn.execute("SELECT id FROM users WHERE email = ?", (DEMO_EMAIL,)).fetchone()
        if row is None:
            cur = conn.execute("INSERT INTO users (email, name, password_hash, created_at) VALUES (?, ?, ?, ?)",
                               (DEMO_EMAIL, DEMO_NAME, hash_password(secrets.token_urlsafe(32)), now_iso()))
            user_id = int(cur.lastrowid)
        else:
            user_id = int(row["id"])
    _start_session(request, response, user_id)
    return User(id=user_id, name=DEMO_NAME, email=DEMO_EMAIL, demo=True)


@router.post("/logout", status_code=204)
def logout(response: Response, fl_session: Optional[str] = Cookie(default=None)):
    if fl_session:
        with connect() as conn:
            conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_token_hash(fl_session),))
    response.delete_cookie(SESSION_COOKIE, path="/")
    response.status_code = 204
    return response


@router.get("/me", response_model=Optional[User])
def me(fl_session: Optional[str] = Cookie(default=None)):
    return current_user(fl_session)
