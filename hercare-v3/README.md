# HerCare

Cycle tracking (like Flo), MiniDoc AI health chat, a health library on PCOS/PCOD and other conditions, goals with a focus timer and app blocker (like Regain), clock-style medicine alarms, and nutrition based on BMI and lab reports.

```
hercare/
├── backend/          Flask API: login check, data sync, MiniDoc AI, report reading, reminders + push
├── web/              The app (HTML/CSS/JS), served by the backend; installable as a PWA
├── .vscode/          One-click tasks to run frontend + backend in VS Code
├── render.yaml       Deploys backend + frontend as two services on Render
└── mobile/           Android app (Capacitor) with native alarms and the app blocker
    └── android-src/  Native Java code copied into the Android project by the setup script
```

## What runs where

| Feature | Browser / PWA | Android app |
|---|---|---|
| Cycle tracker, MiniDoc, nutrition, library | ✅ | ✅ |
| Reminders when HerCare is closed | Notification with vibration and Snooze / Taken buttons | Full alarm: your ringtone, loops until answered, vibration, snooze, over the lock screen, survives restarts |
| Focus timer | ✅ notices when you leave | ✅ |
| Blocking other apps | ❌ not possible in any browser | ✅ opening a blocked app sends you back to HerCare |

---

## 1. Run it locally (10 minutes, no Firebase needed)

Needs Python 3.10+.

```bash
cd backend
python -m venv venv
venv\Scripts\activate            # Windows
# source venv/bin/activate       # Mac/Linux
pip install -r requirements.txt
copy .env.example .env           # Windows   (cp on Mac/Linux)
```

Edit `backend/.env`:

- `SECRET_KEY`: run `python -c "import secrets; print(secrets.token_hex(32))"` and paste the result.
- `AUTH_MODE=dev`: test mode, no Firebase needed.
- `ANTHROPIC_API_KEY`: from console.anthropic.com. **Without this MiniDoc can't answer as an AI.**
- `MINIDOC_MODEL`: check the current model names at https://docs.claude.com/en/docs/about-claude/models.

```bash
python app.py
```

Open **http://127.0.0.1:5000**. Always open it through the server. Opening `index.html` as a file breaks MiniDoc and sync.

If MiniDoc shows a yellow “AI is offline” banner, it tells you exactly what's missing (API key, wrong model name, server not reachable).

## 1a. Run it in VS Code (frontend and backend as two servers)

1. Install **Python 3.10+** (tick “Add Python to PATH”) and **VS Code**.
2. VS Code › **File › Open Folder** › choose the `hercare-v3` folder. Install the recommended Python extension when asked.
3. **Terminal › Run Task… › 1. Set up backend (first time only)**.
4. Open `backend/.env` and fill in `SECRET_KEY` and `ANTHROPIC_API_KEY` (keep `AUTH_MODE=dev`).
5. **Terminal › Run Task… › 2. Run HerCare (backend + frontend)**. Two terminals open: Backend (port 5000) and Frontend (port 5500).
6. Open **http://127.0.0.1:5500** in Chrome.

The frontend finds the backend on port 5000 by itself. To stop, click the bin icon on each terminal. To debug the backend with breakpoints, stop the Backend terminal and press **F5** (Debug backend).

## 2. Background reminders in the browser (web push)

```bash
cd backend
python generate_vapid.py
```

Paste the printed `VAPID_PUBLIC_KEY=...` line into `.env` and restart. In the app, go to Medicine & alarms and tap **Turn on alarms**. Push needs HTTPS in production (localhost is fine for testing).

## 3. Real login: Google + phone OTP (Firebase)

1. Create a project at console.firebase.google.com.
2. Authentication › Sign-in method: enable **Google**, **Phone** and **Anonymous** (Anonymous powers “Continue without an account”).
3. Authentication › Settings › Authorized domains: add your website's domain.
4. Project settings › Your apps › add a **Web app**. Copy `apiKey`, `authDomain`, `projectId`, `appId` into `window.HERCARE.FIREBASE` near the top of `web/index.html`.
5. Project settings › Service accounts › **Generate new private key**. Save it as `backend/firebase-service-account.json`.
6. In `backend/.env` set `AUTH_MODE=firebase`.

Phone OTP sends real SMS, and Firebase may need the Blaze plan for that. While developing, add **test phone numbers** under Sign-in method › Phone.

## 4. Deploy the backend

Any Python host with HTTPS works (Render, Railway, a VPS with nginx).

```bash
gunicorn -w 2 -k gthread --threads 8 -b 0.0.0.0:8000 app:app
```

With more than one worker, set `RUN_SCHEDULER=0` and run the reminder scheduler as its own process: `python scheduler.py`. Keep `hercare.db` on persistent storage and back it up.

## 4b. Deploy frontend and backend as two services on Render (one repo)

`render.yaml` creates both at once: **hercare-api** (the `backend` folder) and **hercare-web** (the `web` folder, a free static site).

1. Put the whole `hercare-v3` folder in a GitHub repo (the `.gitignore` keeps secrets out).
2. Render › **New › Blueprint** › choose the repo. Render reads `render.yaml`.
3. Fill in the values it asks for:
   - `ANTHROPIC_API_KEY`: your key
   - `API_URL` (hercare-web): `https://hercare-api.onrender.com`
   - `CORS_ORIGINS` (hercare-api): `https://hercare-web.onrender.com`
   - `VAPID_PUBLIC_KEY`, `VAPID_CLAIM_EMAIL`: from `python generate_vapid.py` (optional)

   If Render gives your services different addresses, use the real ones shown on each service's page.
4. Open **hercare-api › Environment › Secret Files** and upload `firebase-service-account.json` (and `vapid_private.pem` if you use push). Then **Manual Deploy**.
5. Add `hercare-web.onrender.com` in Firebase › Authentication › Settings › Authorized domains.
6. Open `https://hercare-web.onrender.com`.

If you change `API_URL` later, redeploy hercare-web so the new address is written into the page.

## 5. Build the Android app

Needs Node 18+, Android Studio and JDK 17.

1. Deploy the backend (step 4). Put its HTTPS address in `mobile/capacitor.config.json` → `server.url`.
2. In Firebase, add an **Android app** with package name `com.hercare.app`. Add your debug and release **SHA-1** fingerprints (needed for Google sign-in and phone auth). Download `google-services.json`.
3. Run:
   ```bash
   cd mobile
   npm install
   npm run setup
   ```
   This creates `mobile/android`, removes the template MainActivity and copies in HerCare's native code and manifest.
4. Copy `google-services.json` into `mobile/android/app/`.
5. In `mobile/android/variables.gradle`, add `rgcfaIncludeGoogle = true` inside `ext { }`. This pulls in Google sign-in for the Firebase plugin; check the @capacitor-firebase/authentication docs for your version.
6. `npx cap open android`, then Run.

The native code was written for Capacitor 6 (compileSdk 34). It hasn't been compiled in this environment, so if Android Studio flags a small API mismatch for your SDK version, fix it there.

### First run on the phone
- **Medicine & alarms › Turn on alarms**: allow notifications, “Alarms & reminders” (exact alarms) and full-screen notifications.
- **Goals & focus › Turn on app blocker**: Settings › Accessibility › Installed apps › HerCare focus blocker › On. Then **Choose apps to block**.
- Some phones (Xiaomi, Oppo, Vivo, Realme, Samsung) stop background alarms to save battery. Set HerCare's battery usage to **Unrestricted** and allow **Autostart** if your phone has it.

### Publishing on Google Play
- **Accessibility API**: Play allows it for app blockers only with a prominent disclosure inside the app before the user turns it on (HerCare shows one) and a declaration in Play Console. Explain that it's used only to block apps the user picks during focus sessions.
- **Exact alarms**: HerCare uses `SCHEDULE_EXACT_ALARM`, which the user grants. Don't switch to `USE_EXACT_ALARM`; Play reserves it for alarm-clock and calendar apps.
- **Full-screen alarms** on Android 14+ need the user to allow them (the app sends them to that setting).
- **Health data**: fill in Play's Data safety form, and publish a privacy policy. HerCare stores cycle, symptom and lab data on your server and sends MiniDoc messages to Anthropic.

iPhone: blocking other apps needs Apple's Screen Time API (native Swift plus special approval from Apple), and alarms that ring like the Clock app aren't available to third-party apps. iPhone users get the web version with push notifications.

---

## API overview

All `/api/*` routes except `health`, `minidoc/status`, `push/public-key` and `reminders/action` need `Authorization: Bearer <token>`.

| Route | What it does |
|---|---|
| `GET /api/health` | Server status, auth mode, whether AI and push are configured |
| `GET/DELETE /api/me` | Who am I / delete all my data |
| `GET /api/data`, `GET/POST /api/data/<key>` | Synced app data |
| `GET /api/minidoc/status` | Is the AI configured |
| `POST /api/minidoc/chat` | Streams a reply (server-sent events: `meta`, `delta`, `log`, `error`, `done`) |
| `GET/DELETE /api/minidoc/conversations[/<id>]` | Saved chats |
| `POST /api/reports/extract` | Reads lab values from a photo/PDF (not stored) |
| `GET/POST /api/reminders`, `PUT/DELETE /api/reminders/<id>` | Reminders |
| `POST /api/reminders/<id>/log` | Taken / snoozed / dismissed / missed |
| `POST /api/reminders/action` | Notification buttons (signed token) |
| `GET /api/reminders/history` | Medicine log |
| `GET /api/push/public-key`, `POST /api/push/subscribe` | Web push |

## Don't commit
```
backend/.env
backend/firebase-service-account.json
backend/vapid_private.pem
backend/hercare.db*
mobile/android/app/google-services.json
```
