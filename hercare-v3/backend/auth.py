"""Request authentication: Firebase ID tokens, or device tokens in dev mode."""
import re
from functools import wraps

from flask import current_app, g, jsonify, request

from db import touch_user

_DEV_TOKEN = re.compile(r"dev:[A-Za-z0-9_-]{8,64}")


def init_auth(app):
    if app.config["AUTH_MODE"] == "firebase":
        import firebase_admin

        if not firebase_admin._apps:
            # Reads the service-account JSON named in GOOGLE_APPLICATION_CREDENTIALS.
            firebase_admin.initialize_app()
    elif app.config["AUTH_MODE"] == "dev":
        app.logger.warning("AUTH_MODE=dev: anyone can create an account. Use only for local testing.")
    else:
        raise RuntimeError("AUTH_MODE must be 'firebase' or 'dev'.")


def verify_token(token):
    if current_app.config["AUTH_MODE"] == "dev":
        if not _DEV_TOKEN.fullmatch(token):
            raise ValueError("Invalid dev token")
        return {"uid": token, "anonymous": True}

    from firebase_admin import auth as fb_auth

    decoded = fb_auth.verify_id_token(token)
    provider = decoded.get("firebase", {}).get("sign_in_provider")
    return {"uid": decoded["uid"], "anonymous": provider == "anonymous"}


def require_user(view):
    @wraps(view)
    def wrapper(*args, **kwargs):
        header = request.headers.get("Authorization", "")
        if not header.startswith("Bearer "):
            return jsonify(error="Sign in required."), 401
        try:
            user = verify_token(header[7:].strip())
        except Exception:
            return jsonify(error="Your session has expired. Sign in again."), 401
        g.uid = user["uid"]
        g.anonymous = user["anonymous"]
        touch_user(g.uid)
        return view(*args, **kwargs)

    return wrapper
