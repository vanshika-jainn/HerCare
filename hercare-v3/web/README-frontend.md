# HerCare frontend

The app people see: plain HTML, CSS and JavaScript. No build step.

## Settings (top of index.html)
```js
window.HERCARE = {
  API_BASE: "",            // backend address, see below
  FIREBASE: { apiKey: "", authDomain: "", projectId: "", appId: "" }
};
```

## Option A: served by the backend (simplest)
Keep this folder named `web` next to the `backend` folder. Leave `API_BASE` empty.
Run the backend and open http://127.0.0.1:5000.

## Option B: hosted on its own (Netlify, Vercel, GitHub Pages)
1. Set `API_BASE` to your backend's HTTPS address, e.g. `"https://hercare-api.onrender.com"` (no slash at the end).
2. Upload this folder. On Netlify: Add new site › Deploy manually › drag this folder in.
3. In the backend's settings, set `CORS_ORIGINS` to this site's address, e.g. `https://hercare.netlify.app`.
4. With Firebase: add this site's domain in Firebase › Authentication › Settings › Authorized domains.

Must be served over HTTPS (or localhost) for login, push notifications and the installable app to work.
Don't open index.html by double-clicking it; it needs to be served by a web server.

## Files
- `index.html`: page layout and settings
- `css/styles.css`: all styles
- `js/core.js`: sign-in, API calls, saving, navigation
- `js/cycle.js`: period tracker, predictions, day logs, first-run setup
- `js/minidoc.js`: AI chat, check-in, doctor report
- `js/goals.js`: goals, focus timer, app blocker controls
- `js/reminders.js`: medicine alarms, push, ringing screen
- `js/nutrition.js`: BMI, needs, lab values, report upload
- `js/learn.js`: health library and PCOS check
- `js/main.js`: start-up, dashboard, privacy
- `sw.js`, `manifest.json`, `icon.svg`: offline support, notifications, install as an app
