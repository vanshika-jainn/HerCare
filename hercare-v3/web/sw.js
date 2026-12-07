/* HerCare service worker: offline app shell + reminder notifications with Snooze / Taken. */
const CACHE = "hercare-v3";
// Backend address, passed in by the page when frontend and backend are hosted separately.
const API_BASE = (new URL(self.location.href).searchParams.get("api") || "").replace(/\/$/, "");
const ASSETS = [
  "./", "index.html", "css/styles.css", "manifest.json", "icon.svg",
  "js/core.js", "js/cycle.js", "js/minidoc.js", "js/goals.js",
  "js/reminders.js", "js/nutrition.js", "js/learn.js", "js/main.js"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first for the app files, falling back to the cache when offline. API calls are never cached.
self.addEventListener("fetch", event => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  event.respondWith(
    fetch(event.request)
      .then(resp => {
        const copy = resp.clone();
        caches.open(CACHE).then(c => c.put(event.request, copy));
        return resp;
      })
      .catch(() => caches.match(event.request).then(r => r || caches.match("index.html")))
  );
});

self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = {}; }
  if (data.type !== "reminder") return;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const visible = windows.find(w => w.visibilityState === "visible");
    if (visible) {
      visible.postMessage({ type: "reminder", payload: data }); // the open page rings with its own tone
      return;
    }
    await self.registration.showNotification(data.title, {
      body: data.body,
      tag: "reminder-" + data.id,
      renotify: true,
      requireInteraction: true,
      icon: "icon.svg",
      badge: "icon.svg",
      vibrate: data.vibrate ? [600, 250, 600, 250, 600, 250, 600] : undefined,
      actions: [
        { action: "taken", title: data.kind === "medicine" ? "Taken ✓" : "Done ✓" },
        { action: "snoozed", title: `Snooze ${data.snoozeMinutes} min` }
      ],
      data
    });
  })());
});

self.addEventListener("notificationclick", event => {
  const data = event.notification.data || {};
  event.notification.close();
  if (event.action === "taken" || event.action === "snoozed") {
    event.waitUntil(fetch(API_BASE + "/api/reminders/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: data.actionToken, action: event.action })
    }).catch(() => {}));
    return;
  }
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (windows.length) return windows[0].focus();
    return self.clients.openWindow("./");
  })());
});
