import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import models  # noqa: F401  (registers tables)
from .config import settings
from .database import Base, engine
from .errors import ApiError
from .routers import academic, auth, dashboard, students, teachers

log = logging.getLogger("rising-star")

Base.metadata.create_all(bind=engine)  # dev convenience; use Alembic migrations in production

app = FastAPI(title="Rising Star – School Management API", version="1.0.0",
              docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None)

app.add_middleware(CORSMiddleware, allow_origins=[settings.CLIENT_URL], allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])


@app.middleware("http")
async def security_headers(request: Request, call_next):
    resp = await call_next(request)
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("X-Frame-Options", "DENY")
    resp.headers.setdefault("Referrer-Policy", "same-origin")
    return resp


def _err(status: int, message: str, errors=None):
    body = {"success": False, "message": message}
    if errors:
        body["errors"] = errors
    return JSONResponse(status_code=status, content=body)


@app.exception_handler(ApiError)
async def api_error(_, e: ApiError):
    return _err(e.status, e.message, e.errors)


@app.exception_handler(RequestValidationError)
async def validation_error(_, e: RequestValidationError):
    errors = [{"field": ".".join(str(x) for x in err["loc"][1:]), "message": err["msg"].removeprefix("Value error, ")}
              for err in e.errors()]
    return _err(422, "Validation failed", errors)


@app.exception_handler(StarletteHTTPException)
async def http_error(_, e: StarletteHTTPException):
    return _err(e.status_code, "Route not found" if e.status_code == 404 else str(e.detail))


@app.exception_handler(IntegrityError)
async def integrity_error(_, e: IntegrityError):
    log.warning("Integrity error: %s", e.orig)
    return _err(409, "Operation blocked: duplicate value, or this record is linked to other data")


@app.exception_handler(Exception)
async def unhandled(_, e: Exception):
    log.exception("Unhandled error")
    return _err(500, "Internal server error")


@app.get("/api/health")
def health():
    return {"success": True, "message": "Rising Star API is running"}


for r in (auth.router, students.router, teachers.router, academic.router, dashboard.router):
    app.include_router(r, prefix="/api")

app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")
