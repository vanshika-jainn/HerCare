# HerCare backend

Flask API: checks logins, stores user data (SQLite), runs MiniDoc (Claude), reads lab reports,
and rings reminders through web push. It also serves the frontend if the `web` folder sits next to it.

## Run on your computer
```
python -m venv venv
venv\Scripts\activate              (Mac/Linux: source venv/bin/activate)
pip install -r requirements.txt
copy .env.example .env             (Mac/Linux: cp)
```
Fill in `.env` (SECRET_KEY, ANTHROPIC_API_KEY, AUTH_MODE=dev for testing), then:
```
python app.py
```
API: http://127.0.0.1:5000/api/health. If the `web` folder is next to this one, the app is at http://127.0.0.1:5000.

## Frontend hosted somewhere else
Set `CORS_ORIGINS` in `.env` to the frontend's address, comma-separated if there are several:
```
CORS_ORIGINS=https://hercare.netlify.app,http://localhost:5500
```

## Deploy on Render
- Build: `pip install -r requirements.txt` (Root Directory: `backend`)
- Start: `gunicorn -w 1 -k gthread --threads 8 -b 0.0.0.0:$PORT app:app`
- Environment: everything from `.env`, with `AUTH_MODE=firebase`,
  `GOOGLE_APPLICATION_CREDENTIALS=/etc/secrets/firebase-service-account.json`,
  `VAPID_PRIVATE_KEY_FILE=/etc/secrets/vapid_private.pem`, `HERCARE_DB=/var/data/hercare.db`
- Secret Files: upload `firebase-service-account.json` and `vapid_private.pem`
- Add a Disk mounted at `/var/data`, or the database is wiped on every restart

## Files
- `app.py`: starts the server, CORS, serves the frontend
- `config.py`: settings from `.env`
- `db.py`: database tables
- `auth.py`: Firebase / test-mode login check
- `data_api.py`: saving app data, deleting an account
- `minidoc.py`: AI chat (streaming), saved conversations
- `reports.py`: reading lab values from a photo or PDF
- `reminders.py`: reminders, snooze, history, push subscriptions
- `push.py`: sends notifications
- `scheduler.py`: checks every 20 seconds for reminders that are due
- `generate_vapid.py`: creates push notification keys
