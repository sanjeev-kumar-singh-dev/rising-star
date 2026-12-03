import uuid
from pathlib import Path

from fastapi import UploadFile

from .config import settings
from .errors import ApiError

# content-type → (extension, magic-number check)
_TYPES = {
    "image/jpeg": (".jpg", lambda b: b[:3] == b"\xff\xd8\xff"),
    "image/png": (".png", lambda b: b[:8] == b"\x89PNG\r\n\x1a\n"),
    "image/webp": (".webp", lambda b: b[:4] == b"RIFF" and b[8:12] == b"WEBP"),
    "application/pdf": (".pdf", lambda b: b[:5] == b"%PDF-"),
}
IMAGES = {"image/jpeg", "image/png", "image/webp"}
DOCUMENTS = IMAGES | {"application/pdf"}


def save_upload(file: UploadFile, allowed: set[str], max_mb: int) -> str:
    """Validates type (header + magic bytes) and size, stores under a random name, returns the public URL."""
    if file.content_type not in allowed:
        raise ApiError(400, "File type not allowed")
    data = file.file.read(max_mb * 1024 * 1024 + 1)
    if len(data) > max_mb * 1024 * 1024:
        raise ApiError(400, f"File is too large (max {max_mb} MB)")
    ext, magic_ok = _TYPES[file.content_type]
    if not magic_ok(data):
        raise ApiError(400, "File content does not match its type")
    name = uuid.uuid4().hex + ext  # user-supplied file name never touches the filesystem
    (settings.UPLOAD_DIR / name).write_bytes(data)
    return f"/uploads/{name}"


def remove_file(url: str | None):
    if not url:
        return
    try:
        (settings.UPLOAD_DIR / Path(url).name).unlink(missing_ok=True)
    except OSError:
        pass
