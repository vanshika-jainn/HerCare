"""Medicine and habit reminders: CRUD, snooze, history and web push subscriptions."""
import json
import re
import time
import uuid
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from flask import Blueprint, current_app, g, jsonify, request
from itsdangerous import BadSignature, URLSafeTimedSerializer

from auth import require_user
from db import get_db

bp = Blueprint("reminders", __name__)

KINDS = {"medicine", "appointment", "exercise", "habit"}
ACTIONS = {"taken", "snoozed", "dismissed", "missed", "fired"}


# ---------------------------------------------------------------- scheduling
def compute_next(rem, after_utc):
    """Next time (UTC seconds) the reminder should ring after `after_utc`, or None."""
    tz = ZoneInfo(rem["timezone"] or "Asia/Kolkata")
    hour, minute = map(int, rem["time"].split(":"))
    days = rem["days"] if isinstance(rem["days"], list) else json.loads(rem["days"] or "[]")

    if not days:  # one-time reminder
        if not rem.get("date"):
            return None
        d = date.fromisoformat(rem["date"])
        ts = datetime(d.year, d.month, d.day, hour, minute, tzinfo=tz).timestamp()
        return ts if ts > after_utc else None

    local = datetime.fromtimestamp(after_utc, tz)
    for i in range(0, 8):
        d = local.date() + timedelta(days=i)
        if d.weekday() in days:
            ts = datetime(d.year, d.month, d.day, hour, minute, tzinfo=tz).timestamp()
            if ts > after_utc:
                return ts
    return None


def parse_reminder(body):
    if not isinstance(body, dict):
        raise ValueError("Send the reminder details as JSON.")
    title = str(body.get("title", "")).strip()[:100]
    if not title:
        raise ValueError("Add a name for the reminder.")
    kind = body.get("kind", "medicine")
    if kind not in KINDS:
        raise ValueError("Pick a reminder type.")
    t = str(body.get("time", ""))
    if not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", t):
        raise ValueError("Pick a time.")
    raw_days = body.get("days") or []
    if not isinstance(raw_days, list):
        raise ValueError("Days must be a list.")
    days = sorted({int(d) for d in raw_days if isinstance(d, (int, str)) and str(d).isdigit() and 0 <= int(d) <= 6})
    d = None
    if not days:
        d = str(body.get("date") or "")
        try:
            date.fromisoformat(d)
        except ValueError:
            raise ValueError("Pick a date for a one-time reminder, or choose days to repeat.")
    tz = str(body.get("timezone") or "Asia/Kolkata")
    try:
        ZoneInfo(tz)
    except Exception:
        raise ValueError("Unknown time zone.")
    try:
        snooze = max(1, min(60, int(body.get("snooze_minutes", 10))))
    except (TypeError, ValueError):
        snooze = 10
    return {
        "title": title, "kind": kind, "time": t, "days": days, "date": d, "timezone": tz,
        "ringtone": str(body.get("ringtone") or "default")[:300],
        "vibrate": 1 if body.get("vibrate", True) else 0,
        "snooze_minutes": snooze,
        "enabled": 1 if body.get("enabled", True) else 0,
    }


def to_json(row):
    r = dict(row)
    r["days"] = json.loads(r["days"])
    r["vibrate"] = bool(r["vibrate"])
    r["enabled"] = bool(r["enabled"])
    r.pop("uid", None)
    return r


def log_action(db, rem, action, source):
    db.execute(
        "INSERT INTO reminder_log (reminder_id, uid, title, action, source, at) VALUES (?, ?, ?, ?, ?, ?)",
        (rem["id"], rem["uid"], rem["title"], action, source, time.time()),
    )


def apply_action(db, rem, action, source, snooze_minutes=None):
    if action == "snoozed":
        minutes = snooze_minutes or rem["snooze_minutes"]
        db.execute("UPDATE reminders SET snoozed_until = ?, updated_at = ? WHERE id = ?",
                   (time.time() + minutes * 60, time.time(), rem["id"]))
    elif action in ("taken", "dismissed"):
        db.execute("UPDATE reminders SET snoozed_until = NULL, updated_at = ? WHERE id = ?",
                   (time.time(), rem["id"]))
    log_action(db, rem, action, source)
    db.commit()


def action_serializer():
    return URLSafeTimedSerializer(current_app.config["SECRET_KEY"], salt="reminder-action")


# ---------------------------------------------------------------- routes
@bp.get("/api/reminders")
@require_user
def list_reminders():
    rows = get_db().execute("SELECT * FROM reminders WHERE uid = ? ORDER BY time", (g.uid,)).fetchall()
    return jsonify(reminders=[to_json(r) for r in rows])


@bp.post("/api/reminders")
@require_user
def create_reminder():
    try:
        r = parse_reminder(request.get_json(silent=True))
    except ValueError as e:
        return jsonify(error=str(e)), 400
    db = get_db()
    if db.execute("SELECT COUNT(*) FROM reminders WHERE uid = ?", (g.uid,)).fetchone()[0] >= 50:
        return jsonify(error="You can have up to 50 reminders."), 400
    now = time.time()
    rid = uuid.uuid4().hex
    nxt = compute_next(r, now) if r["enabled"] else None
    db.execute(
        """INSERT INTO reminders (id, uid, title, kind, time, days, date, timezone, ringtone, vibrate,
               snooze_minutes, enabled, next_fire_utc, snoozed_until, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)""",
        (rid, g.uid, r["title"], r["kind"], r["time"], json.dumps(r["days"]), r["date"], r["timezone"],
         r["ringtone"], r["vibrate"], r["snooze_minutes"], r["enabled"], nxt, now, now),
    )
    db.commit()
    row = db.execute("SELECT * FROM reminders WHERE id = ?", (rid,)).fetchone()
    return jsonify(reminder=to_json(row)), 201


@bp.put("/api/reminders/<rid>")
@require_user
def update_reminder(rid):
    db = get_db()
    if not db.execute("SELECT 1 FROM reminders WHERE id = ? AND uid = ?", (rid, g.uid)).fetchone():
        return jsonify(error="Reminder not found."), 404
    try:
        r = parse_reminder(request.get_json(silent=True))
    except ValueError as e:
        return jsonify(error=str(e)), 400
    now = time.time()
    nxt = compute_next(r, now) if r["enabled"] else None
    db.execute(
        """UPDATE reminders SET title=?, kind=?, time=?, days=?, date=?, timezone=?, ringtone=?, vibrate=?,
               snooze_minutes=?, enabled=?, next_fire_utc=?, snoozed_until=NULL, updated_at=?
           WHERE id = ? AND uid = ?""",
        (r["title"], r["kind"], r["time"], json.dumps(r["days"]), r["date"], r["timezone"], r["ringtone"],
         r["vibrate"], r["snooze_minutes"], r["enabled"], nxt, now, rid, g.uid),
    )
    db.commit()
    return jsonify(reminder=to_json(db.execute("SELECT * FROM reminders WHERE id = ?", (rid,)).fetchone()))


@bp.delete("/api/reminders/<rid>")
@require_user
def delete_reminder(rid):
    db = get_db()
    db.execute("DELETE FROM reminders WHERE id = ? AND uid = ?", (rid, g.uid))
    db.commit()
    return jsonify(ok=True)


@bp.post("/api/reminders/<rid>/log")
@require_user
def log_reminder(rid):
    body = request.get_json(silent=True) or {}
    action = body.get("action")
    if action not in ACTIONS:
        return jsonify(error="Unknown action."), 400
    db = get_db()
    row = db.execute("SELECT * FROM reminders WHERE id = ? AND uid = ?", (rid, g.uid)).fetchone()
    if not row:
        return jsonify(error="Reminder not found."), 404
    source = str(body.get("source") or "web")[:20]
    apply_action(db, dict(row), action, source, body.get("snooze_minutes"))
    return jsonify(ok=True)


@bp.post("/api/reminders/action")
def notification_action():
    """Called by the service worker from a notification button (no login token there)."""
    body = request.get_json(silent=True) or {}
    action = body.get("action")
    if action not in ("taken", "snoozed", "dismissed"):
        return jsonify(error="Unknown action."), 400
    try:
        data = action_serializer().loads(str(body.get("token", "")), max_age=2 * 86400)
    except BadSignature:
        return jsonify(error="This notification has expired."), 400
    db = get_db()
    row = db.execute("SELECT * FROM reminders WHERE id = ? AND uid = ?", (data["r"], data["u"])).fetchone()
    if not row:
        return jsonify(error="Reminder not found."), 404
    apply_action(db, dict(row), action, "notification")
    return jsonify(ok=True)


@bp.get("/api/reminders/history")
@require_user
def history():
    try:
        days = max(1, min(90, int(request.args.get("days", 14))))
    except ValueError:
        days = 14
    rows = get_db().execute(
        """SELECT reminder_id, title, action, source, at FROM reminder_log
           WHERE uid = ? AND at > ? AND action != 'fired' ORDER BY at DESC LIMIT 300""",
        (g.uid, time.time() - days * 86400),
    ).fetchall()
    return jsonify(history=[dict(r) for r in rows])


# ---------------------------------------------------------------- web push
@bp.get("/api/push/public-key")
def push_public_key():
    return jsonify(key=current_app.config["VAPID_PUBLIC_KEY"] or None)


@bp.post("/api/push/subscribe")
@require_user
def push_subscribe():
    sub = (request.get_json(silent=True) or {}).get("subscription") or {}
    endpoint = sub.get("endpoint")
    keys = sub.get("keys") or {}
    if not (isinstance(endpoint, str) and endpoint.startswith("https://") and keys.get("p256dh") and keys.get("auth")):
        return jsonify(error="Invalid push subscription."), 400
    db = get_db()
    db.execute(
        """INSERT INTO push_subscriptions (endpoint, uid, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(endpoint) DO UPDATE SET uid = excluded.uid, p256dh = excluded.p256dh, auth = excluded.auth""",
        (endpoint, g.uid, keys["p256dh"], keys["auth"], time.time()),
    )
    db.commit()
    return jsonify(ok=True)


@bp.post("/api/push/unsubscribe")
@require_user
def push_unsubscribe():
    endpoint = (request.get_json(silent=True) or {}).get("endpoint")
    db = get_db()
    db.execute("DELETE FROM push_subscriptions WHERE endpoint = ? AND uid = ?", (endpoint, g.uid))
    db.commit()
    return jsonify(ok=True)
