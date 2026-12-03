import secrets
import string
from datetime import datetime, timezone


def now() -> datetime:
    """Naive UTC 'now' (consistent across SQLite/MySQL)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def temp_password() -> str:
    """Readable temporary password, e.g. Rs-aB3dE9fG9 (always has letters + digits)."""
    alphabet = string.ascii_letters + string.digits
    return "Rs-" + "".join(secrets.choice(alphabet) for _ in range(8)) + "9"
