import math

from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse


def ok(data=None, message: str = "OK", status: int = 200, meta: dict | None = None):
    """Consistent shape: { success, message, data, [meta] }"""
    body = {"success": True, "message": message, "data": data}
    if meta is not None:
        body["meta"] = meta
    return JSONResponse(status_code=status, content=jsonable_encoder(body))


def created(data=None, message: str = "Created"):
    return ok(data, message, 201)


def page_meta(total: int, page: int, limit: int) -> dict:
    return {"total": total, "page": page, "limit": limit, "total_pages": max(math.ceil(total / limit), 1)}
