"""Settings, read from environment variables (or backend/.env)."""
import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


def _list(name, default=""):
    return [x.strip() for x in os.environ.get(name, default).split(",") if x.strip()]


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "")
    DB_PATH = os.environ.get("HERCARE_DB", str(BASE_DIR / "hercare.db"))
    WEB_DIR = os.environ.get("HERCARE_WEB_DIR", str(BASE_DIR.parent / "web"))

    # "firebase" verifies Firebase ID tokens. "dev" accepts device tokens
    # (dev:<id>) so you can test locally without Firebase. Never use dev in production.
    AUTH_MODE = os.environ.get("AUTH_MODE", "firebase").lower()

    ANTHROPIC_API_KEY = os.environ.get("ANTHROPIC_API_KEY", "")
    MINIDOC_MODEL = os.environ.get("MINIDOC_MODEL", "claude-sonnet-5-5")
    MINIDOC_LIMIT_PER_HOUR = int(os.environ.get("MINIDOC_LIMIT_PER_HOUR", "40"))

    VAPID_PUBLIC_KEY = os.environ.get("VAPID_PUBLIC_KEY", "")
    VAPID_PRIVATE_KEY_FILE = os.environ.get("VAPID_PRIVATE_KEY_FILE", str(BASE_DIR / "vapid_private.pem"))
    VAPID_CLAIM_EMAIL = os.environ.get("VAPID_CLAIM_EMAIL", "mailto:admin@example.com")

    # Origins allowed to call the API from another origin (e.g. a bundled Capacitor app).
    # Local addresses (VS Code on port 5500, the Android app) are always allowed; add your live frontend in .env.
    CORS_ORIGINS = sorted(set(
        ["https://localhost", "capacitor://localhost", "http://localhost",
         "http://127.0.0.1:5500", "http://localhost:5500", "http://127.0.0.1:5501", "http://localhost:5501"]
        + _list("CORS_ORIGINS")
    ))

    # Run the reminder scheduler inside the web process. Set to 0 when you run
    # several gunicorn workers, and start `python scheduler.py` separately instead.
    RUN_SCHEDULER = os.environ.get("RUN_SCHEDULER", "1") == "1"

    MAX_CONTENT_LENGTH = 10 * 1024 * 1024


def as_dict():
    return {k: getattr(Config, k) for k in dir(Config) if k.isupper()}
