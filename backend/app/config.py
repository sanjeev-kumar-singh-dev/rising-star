import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


class Settings:
    ENV = os.getenv("APP_ENV", "development")
    IS_PROD = ENV == "production"
    DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'rising_star.db'}")
    CLIENT_URL = os.getenv("CLIENT_URL", "http://localhost:5173")
    JWT_SECRET = os.getenv("JWT_SECRET", "")
    ACCESS_TTL_MINUTES = int(os.getenv("ACCESS_TTL_MINUTES", "15"))
    REFRESH_TTL_DAYS = int(os.getenv("REFRESH_TTL_DAYS", "7"))
    UPLOAD_DIR = BASE_DIR / "uploads"


settings = Settings()

if not settings.JWT_SECRET:
    if settings.IS_PROD:
        raise RuntimeError("JWT_SECRET must be set in production")
    settings.JWT_SECRET = "dev-only-insecure-secret-change-me-please-0123456789"

settings.UPLOAD_DIR.mkdir(exist_ok=True)
