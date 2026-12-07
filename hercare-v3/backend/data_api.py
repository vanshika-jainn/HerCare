"""Per-user app data (cycle logs, goals, nutrition, settings) and account deletion."""
import json
import time

from flask import Blueprint, g, jsonify, request

from auth import require_user
from db import get_db

bp = Blueprint("data", __name__)

ALLOWED_KEYS = {
    "periodLogs", "dayLogs", "goals", "goalProgress", "focusStats",
    "blocklist", "nutritionProfile", "labReport", "settings",
}
MAX_VALUE_BYTES = 400_000


@bp.get("/api/me")
@require_user
def me():
    return jsonify(uid=g.uid, anonymous=g.anonymous)


@bp.delete("/api/me")
@require_user
def delete_me():
    db = get_db()
    for table in ("user_data", "reminders", "reminder_log", "push_subscriptions", "conversations", "users"):
        db.execute(f"DELETE FROM {table} WHERE uid = ?", (g.uid,))
    db.commit()
    return jsonify(ok=True)


@bp.get("/api/data")
@require_user
def get_all():
    rows = get_db().execute("SELECT key, value FROM user_data WHERE uid = ?", (g.uid,)).fetchall()
    return jsonify(data={r["key"]: json.loads(r["value"]) for r in rows})


@bp.get("/api/data/<key>")
@require_user
def get_one(key):
    if key not in ALLOWED_KEYS:
        return jsonify(error="Unknown data type."), 400
    row = get_db().execute(
        "SELECT value FROM user_data WHERE uid = ? AND key = ?", (g.uid, key)
    ).fetchone()
    return jsonify(data=json.loads(row["value"]) if row else None)


@bp.post("/api/data/<key>")
@require_user
def put_one(key):
    if key not in ALLOWED_KEYS:
        return jsonify(error="Unknown data type."), 400
    body = request.get_json(silent=True)
    if not isinstance(body, dict) or "data" not in body:
        return jsonify(error="Request must include a data field."), 400
    raw = json.dumps(body["data"], ensure_ascii=False)
    if len(raw.encode("utf-8")) > MAX_VALUE_BYTES:
        return jsonify(error="This entry is too large to save."), 413
    db = get_db()
    db.execute(
        """INSERT INTO user_data (uid, key, value, updated_at) VALUES (?, ?, ?, ?)
           ON CONFLICT(uid, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at""",
        (g.uid, key, raw, time.time()),
    )
    db.commit()
    return jsonify(ok=True)


@bp.delete("/api/data")
@require_user
def delete_data():
    db = get_db()
    db.execute("DELETE FROM user_data WHERE uid = ?", (g.uid,))
    db.commit()
    return jsonify(ok=True)
