import time
from collections import defaultdict

import jwt
from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .database import get_db
from .errors import ApiError
from .models import AuditLog, User
from .security import decode_access_token

_bearer = HTTPBearer(auto_error=False)


def get_current_user(creds: HTTPAuthorizationCredentials | None = Depends(_bearer), db: Session = Depends(get_db)) -> User:
    if not creds:
        raise ApiError(401, "Authentication required")
    try:
        payload = decode_access_token(creds.credentials)
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise ApiError(401, "Invalid or expired token")
    user = db.get(User, user_id)
    if not user or not user.is_active:
        raise ApiError(401, "Account not found or disabled")
    return user


def require_roles(*roles: str):
    """SUPER_ADMIN always passes. Usage: Depends(require_roles('ADMIN', 'TEACHER'))"""

    def checker(user: User = Depends(get_current_user)) -> User:
        if user.role == "SUPER_ADMIN" or user.role in roles:
            return user
        raise ApiError(403, "You do not have permission to perform this action")

    return checker


ADMIN = require_roles("ADMIN")
STAFF = require_roles("ADMIN", "TEACHER")

# ───────── tiny in-memory brute-force limiter (use Redis/slowapi when scaling out) ─────────
_hits: dict[str, list[float]] = defaultdict(list)


def strict_limit(request: Request, max_hits: int = 20, window: int = 900):
    key = f"{request.url.path}:{request.client.host if request.client else 'unknown'}"
    t = time.time()
    _hits[key] = [x for x in _hits[key] if t - x < window]
    if len(_hits[key]) >= max_hits:
        raise ApiError(429, "Too many attempts. Try again in 15 minutes.")
    _hits[key].append(t)


def audit(db: Session, user: User | None, action: str, entity: str | None = None, entity_id=None, meta=None, ip=None):
    """Best-effort audit log; never breaks the request."""
    try:
        db.add(AuditLog(user_id=user.id if user else None, action=action, entity=entity,
                        entity_id=str(entity_id) if entity_id is not None else None, meta=meta, ip=ip))
        db.commit()
    except Exception:  # noqa: BLE001
        db.rollback()
