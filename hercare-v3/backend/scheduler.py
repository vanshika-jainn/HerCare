"""Fires due reminders. Runs inside app.py (RUN_SCHEDULER=1) or alone: python scheduler.py"""
import logging
import time

from db import connect
from push import reminder_payload, send_to_user
from reminders import compute_next

log = logging.getLogger("hercare.scheduler")
MISSED_AFTER = 30 * 60  # don't ring reminders that are more than 30 minutes overdue


def run_due(cfg):
    conn = connect(cfg["DB_PATH"])
    try:
        now = time.time()
        rows = conn.execute(
            """SELECT * FROM reminders
               WHERE (enabled = 1 AND next_fire_utc IS NOT NULL AND next_fire_utc <= ?)
                  OR (snoozed_until IS NOT NULL AND snoozed_until <= ?)""",
            (now, now),
        ).fetchall()
        for row in rows:
            rem = dict(row)
            fire = False
            snoozed = rem["snoozed_until"]
            nxt = rem["next_fire_utc"]
            if snoozed and snoozed <= now:
                fire = True
                snoozed = None
            if rem["enabled"] and nxt and nxt <= now:
                if now - nxt > MISSED_AFTER:
                    conn.execute(
                        "INSERT INTO reminder_log (reminder_id, uid, title, action, source, at) VALUES (?, ?, ?, 'missed', 'server', ?)",
                        (rem["id"], rem["uid"], rem["title"], now),
                    )
                else:
                    fire = True
                nxt = compute_next(rem, now)
            enabled = rem["enabled"] if (nxt is not None or rem["days"] != "[]") else 0
            conn.execute(
                "UPDATE reminders SET next_fire_utc = ?, snoozed_until = ?, enabled = ? WHERE id = ?",
                (nxt, snoozed, enabled, rem["id"]),
            )
            if fire:
                send_to_user(conn, cfg, rem["uid"], reminder_payload(rem, cfg))
                conn.execute(
                    "INSERT INTO reminder_log (reminder_id, uid, title, action, source, at) VALUES (?, ?, ?, 'fired', 'server', ?)",
                    (rem["id"], rem["uid"], rem["title"], now),
                )
        conn.commit()
    finally:
        conn.close()


def run_forever(cfg, interval=20):
    log.info("Reminder scheduler started")
    while True:
        try:
            run_due(cfg)
        except Exception:
            log.exception("Scheduler run failed")
        time.sleep(interval)


if __name__ == "__main__":
    from config import as_dict
    from db import init_db

    logging.basicConfig(level=logging.INFO)
    cfg = as_dict()
    if not cfg["SECRET_KEY"]:
        raise SystemExit("Set SECRET_KEY in backend/.env (the web app must use the same value).")
    init_db(cfg["DB_PATH"])
    run_forever(cfg)
