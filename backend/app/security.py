import hashlib
import secrets
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt

from .config import settings


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt(12)).decode()


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), hashed.encode())
    except ValueError:
        return False


def create_access_token(user) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TTL_MINUTES)
    return jwt.encode({"sub": str(user.id), "role": user.role, "exp": exp}, settings.JWT_SECRET, algorithm="HS256")


def decode_access_token(token: str) -> dict:
    return jwt.decode(token, settings.JWT_SECRET, algorithms=["HS256"])


# Refresh / reset tokens are random strings; only their SHA-256 hash is stored.
def opaque_token() -> str:
    return secrets.token_hex(48)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
