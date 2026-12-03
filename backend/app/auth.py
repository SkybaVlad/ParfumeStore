import hashlib
import secrets
import sqlite3
import time

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .database import get_db
from .schemas import Identity, Login, Token

router = APIRouter(prefix="/auth", tags=["auth"])
bearer = HTTPBearer(auto_error=False)
hasher = PasswordHasher()
TOKEN_LIFETIME = 15 * 60


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def unauthorized(detail: str) -> HTTPException:
    return HTTPException(401, detail, headers={"WWW-Authenticate": "Bearer"})


def seed_account(db: sqlite3.Connection, credentials: Login) -> None:
    db.execute(
        """INSERT INTO demo_account (id, username, password_hash) VALUES (1, ?, ?)
           ON CONFLICT(id) DO NOTHING""",
        (credentials.username, hasher.hash(credentials.password)),
    )


@router.post("/login")
def login(credentials: Login, db: sqlite3.Connection = Depends(get_db)) -> Token:
    account = db.execute("SELECT * FROM demo_account WHERE id = 1").fetchone()
    if account is None:
        raise unauthorized("Invalid credentials")
    try:
        hasher.verify(account["password_hash"], credentials.password)
    except VerifyMismatchError:
        raise unauthorized("Invalid credentials") from None
    if credentials.username != account["username"]:
        raise unauthorized("Invalid credentials")

    now = int(time.time())
    token = secrets.token_urlsafe(32)
    with db:
        db.execute("DELETE FROM tokens WHERE expires_at <= ?", (now,))
        db.execute(
            "INSERT INTO tokens (digest, expires_at, account_id) VALUES (?, ?, ?)",
            (digest(token), now + TOKEN_LIFETIME, account["id"]),
        )
    return Token(access_token=token, expires_in=TOKEN_LIFETIME)


def authenticate(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: sqlite3.Connection = Depends(get_db),
) -> Identity:
    if credentials is None:
        raise unauthorized("Bearer token required")
    account = db.execute(
        """SELECT username FROM tokens JOIN demo_account ON demo_account.id = tokens.account_id
           WHERE digest = ? AND expires_at > ?""",
        (digest(credentials.credentials), int(time.time())),
    ).fetchone()
    if account is None:
        raise unauthorized("Invalid or expired token")
    return Identity(username=account["username"])


@router.get("/me")
def me(identity: Identity = Depends(authenticate)) -> Identity:
    return identity

