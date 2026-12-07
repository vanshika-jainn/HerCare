"""HerCare backend. Run from the backend folder: python app.py"""
import logging
import os
import secrets
import threading

from flask import Flask, jsonify, make_response, request, send_from_directory

import data_api
import minidoc
import reminders
import reports
from auth import init_auth
from config import Config
from db import close_db, init_db
from push import push_enabled
from scheduler import run_forever

_scheduler_started = False


def create_app():
    global _scheduler_started
    logging.basicConfig(level=logging.INFO)
    app = Flask(__name__, static_folder=Config.WEB_DIR, static_url_path="")
    app.config.from_object(Config)
    if not app.config["SECRET_KEY"]:
        app.config["SECRET_KEY"] = secrets.token_hex(32)
        app.logger.warning("SECRET_KEY isn't set; notification buttons stop working after a restart. Set it in .env.")

    if not app.config["ANTHROPIC_API_KEY"]:
        app.logger.warning("ANTHROPIC_API_KEY isn't set in backend/.env: MiniDoc will only give short prepared answers.")
    init_db(app.config["DB_PATH"])
    init_auth(app)
    app.teardown_appcontext(close_db)
    for module in (data_api, minidoc, reports, reminders):
        app.register_blueprint(module.bp)

    @app.before_request
    def preflight():
        if request.method == "OPTIONS" and request.path.startswith("/api/"):
            return make_response("", 204)

    @app.after_request
    def add_headers(resp):
        origin = request.headers.get("Origin")
        if origin and origin in app.config["CORS_ORIGINS"]:
            resp.headers["Access-Control-Allow-Origin"] = origin
            resp.headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type"
            resp.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS"
            resp.headers["Vary"] = "Origin"
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        if request.path.startswith("/api/"):
            resp.headers.setdefault("Cache-Control", "no-store")
        return resp

    @app.get("/")
    def index():
        return send_from_directory(app.static_folder, "index.html")

    @app.get("/sw.js")
    def service_worker():
        resp = send_from_directory(app.static_folder, "sw.js", max_age=0)
        resp.headers["Service-Worker-Allowed"] = "/"
        return resp

    @app.get("/api/health")
    def health():
        return jsonify(
            status="ok",
            auth_mode=app.config["AUTH_MODE"],
            ai=bool(app.config["ANTHROPIC_API_KEY"]),
            push=push_enabled(app.config),
        )

    @app.errorhandler(413)
    def too_large(_e):
        return jsonify(error="That upload is too large."), 413

    if app.config["RUN_SCHEDULER"] and not _scheduler_started:
        _scheduler_started = True
        threading.Thread(target=run_forever, args=(dict(app.config),), daemon=True).start()

    return app


app = create_app()

if __name__ == "__main__":
    app.run(host=os.environ.get("HOST", "127.0.0.1"), port=int(os.environ.get("PORT", "5000")), threaded=True)
