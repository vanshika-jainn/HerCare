"""Send reminder notifications with Web Push."""
import json
import logging
import os

from itsdangerous import URLSafeTimedSerializer

log = logging.getLogger("hercare.push")

BODIES = {
    "medicine": "Time for your medicine 💊",
    "exercise": "Time to move 🌿",
    "appointment": "Appointment reminder 📅",
    "habit": "Your reminder ✨",
}


def push_enabled(cfg):
    return bool(cfg["VAPID_PUBLIC_KEY"]) and os.path.isfile(cfg["VAPID_PRIVATE_KEY_FILE"])


def reminder_payload(rem, cfg):
    token = URLSafeTimedSerializer(cfg["SECRET_KEY"], salt="reminder-action").dumps({"r": rem["id"], "u": rem["uid"]})
    return {
        "type": "reminder",
        "id": rem["id"],
        "title": rem["title"],
        "body": BODIES.get(rem["kind"], "Reminder"),
        "kind": rem["kind"],
        "vibrate": bool(rem["vibrate"]),
        "ringtone": rem["ringtone"],
        "snoozeMinutes": rem["snooze_minutes"],
        "actionToken": token,
    }


def send_to_user(conn, cfg, uid, payload):
    if not push_enabled(cfg):
        return 0
    from pywebpush import WebPushException, webpush

    sent = 0
    subs = conn.execute("SELECT * FROM push_subscriptions WHERE uid = ?", (uid,)).fetchall()
    for s in subs:
        try:
            webpush(
                subscription_info={"endpoint": s["endpoint"], "keys": {"p256dh": s["p256dh"], "auth": s["auth"]}},
                data=json.dumps(payload),
                vapid_private_key=cfg["VAPID_PRIVATE_KEY_FILE"],
                vapid_claims={"sub": cfg["VAPID_CLAIM_EMAIL"]},
                ttl=900,
                headers={"Urgency": "high"},
            )
            sent += 1
        except WebPushException as exc:
            status = exc.response.status_code if exc.response is not None else None
            if status in (404, 410):
                conn.execute("DELETE FROM push_subscriptions WHERE endpoint = ?", (s["endpoint"],))
            else:
                log.warning("Push failed with status %s", status)
    conn.commit()
    return sent
