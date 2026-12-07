"use strict";
/* Medicine & alarms.
   Android app: real alarms (AlarmManager) with device ringtones, vibration, snooze, even when HerCare is closed.
   Browser: server push notifications with vibration + Snooze/Taken buttons; a ringing screen when HerCare is open. */

let reminderList = [];
let editingReminderId = null;
let pushActive = false;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]; // index = Python weekday
const KIND_ICON = { medicine: "💊", exercise: "🌿", appointment: "📅", habit: "✨" };

/* Built-in tones for the browser ringing screen (WebAudio, no files needed). */
const WEB_TONES = {
  chime: { label: "Chime", notes: [[880, 0], [660, 0.3], [990, 0.6]] },
  bells: { label: "Bells", notes: [[1046, 0], [784, 0.2], [1046, 0.4], [784, 0.6]] },
  pulse: { label: "Pulse", notes: [[740, 0], [740, 0.15], [740, 0.3]] },
  gentle: { label: "Gentle rise", notes: [[523, 0], [659, 0.35], [784, 0.7]] }
};
let audioCtx = null, ringTimer = null, previewTimer = null;

function ensureAudio() {
  if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audioCtx = null; } }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}
document.addEventListener("pointerdown", ensureAudio, { once: true });

function playToneOnce(key) {
  const ctx = ensureAudio();
  const tone = WEB_TONES[key] || WEB_TONES.chime;
  if (!ctx) return;
  tone.notes.forEach(([f, t]) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
    g.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.45);
    o.connect(g).connect(ctx.destination);
    o.start(ctx.currentTime + t);
    o.stop(ctx.currentTime + t + 0.5);
  });
}

/* ---------------- tones list ---------------- */
async function fillToneSelect() {
  const sel = $("remTone");
  sel.replaceChildren();
  if (Native.available) {
    sel.append(el("option", { value: "default", text: "Default alarm" }));
    try {
      const { ringtones } = await Native.plugin.listRingtones();
      (ringtones || []).forEach(r => sel.append(el("option", { value: r.uri, text: r.title })));
    } catch (e) { /* keep default */ }
  } else {
    Object.entries(WEB_TONES).forEach(([k, t]) => sel.append(el("option", { value: k, text: t.label })));
  }
}

$("remPreviewBtn").addEventListener("click", async () => {
  const v = $("remTone").value;
  if (Native.available) {
    await Native.plugin.previewRingtone({ uri: v });
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => Native.plugin.stopPreview(), 4000);
  } else playToneOnce(v);
});

/* ---------------- form ---------------- */
WEEKDAYS.forEach((d, i) => $("remDays").append(el("button", {
  type: "button", class: "chip", text: d, "data-day": String(i), "aria-pressed": "false",
  onclick: ev => ev.target.setAttribute("aria-pressed", String(ev.target.getAttribute("aria-pressed") !== "true"))
})));

function syncRepeat() {
  const r = $("remRepeat").value;
  $("remDays").hidden = r !== "days";
  $("remDateWrap").hidden = r !== "once";
}
$("remRepeat").addEventListener("change", syncRepeat);

function resetReminderForm() {
  editingReminderId = null;
  $("reminderForm").reset();
  $("remSnooze").value = "10";
  $("remVibrate").checked = true;
  $("remDays").querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", "false"));
  $("reminderFormTitle").textContent = "Add a reminder";
  $("remSaveBtn").textContent = "Save reminder";
  $("remCancelEdit").hidden = true;
  syncRepeat();
}
$("remCancelEdit").addEventListener("click", resetReminderForm);

function editReminder(r) {
  editingReminderId = r.id;
  $("remTitle").value = r.title;
  $("remKind").value = r.kind;
  $("remTime").value = r.time;
  const daily = r.days.length === 7;
  $("remRepeat").value = !r.days.length ? "once" : daily ? "daily" : "days";
  $("remDays").querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", String(r.days.includes(Number(c.dataset.day)))));
  $("remDate").value = r.date || "";
  if ([...$("remTone").options].some(o => o.value === r.ringtone)) $("remTone").value = r.ringtone;
  $("remSnooze").value = String(r.snooze_minutes);
  $("remVibrate").checked = r.vibrate;
  $("reminderFormTitle").textContent = "Edit reminder";
  $("remSaveBtn").textContent = "Save changes";
  $("remCancelEdit").hidden = false;
  syncRepeat();
  $("reminderForm").scrollIntoView({ block: "start" });
}

$("reminderForm").addEventListener("submit", async e => {
  e.preventDefault();
  const repeat = $("remRepeat").value;
  const days = repeat === "daily" ? [0, 1, 2, 3, 4, 5, 6]
    : repeat === "days" ? [...$("remDays").querySelectorAll('.chip[aria-pressed="true"]')].map(c => Number(c.dataset.day)) : [];
  if (repeat === "days" && !days.length) { showToast("Pick at least one day."); return; }
  if (repeat === "once" && !$("remDate").value) { showToast("Pick a date."); return; }
  const body = {
    title: $("remTitle").value.trim(), kind: $("remKind").value, time: $("remTime").value, days,
    date: repeat === "once" ? $("remDate").value : null,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
    ringtone: $("remTone").value || "default", vibrate: $("remVibrate").checked,
    snooze_minutes: Number($("remSnooze").value), enabled: true
  };
  try {
    if (editingReminderId) await api(`/api/reminders/${editingReminderId}`, { method: "PUT", body });
    else await api("/api/reminders", { method: "POST", body });
    showToast(editingReminderId ? "Reminder updated." : "Reminder saved.");
    resetReminderForm();
    await loadReminders();
  } catch (err) { showToast(err.message); }
});

/* ---------------- list ---------------- */
function repeatText(r) {
  if (!r.days.length) return `Once, ${r.date ? displayDate(r.date) : ""}`;
  if (r.days.length === 7) return "Every day";
  return r.days.map(d => WEEKDAYS[d]).join(", ");
}

function renderReminders() {
  const box = $("reminderList");
  box.replaceChildren();
  if (!reminderList.length) { box.append(el("p", { class: "muted", text: "No reminders yet. Add your first one above." })); renderDashboard(); return; }
  reminderList.forEach(r => {
    const toggle = el("input", { type: "checkbox", "aria-label": `${r.title} on or off` });
    toggle.checked = r.enabled;
    toggle.addEventListener("change", async () => {
      try { await api(`/api/reminders/${r.id}`, { method: "PUT", body: { ...r, enabled: toggle.checked } }); await loadReminders(); }
      catch (e) { showToast(e.message); toggle.checked = !toggle.checked; }
    });
    box.append(el("div", { class: "reminder-row" + (r.enabled ? "" : " off") },
      el("div", { class: "goal-icon", text: KIND_ICON[r.kind] || "⏰" }),
      el("div", {},
        el("div", { class: "reminder-time", text: r.time }),
        el("div", { class: "goal-name", text: r.title }),
        el("div", { class: "muted small", text: `${repeatText(r)}. Snooze ${r.snooze_minutes} min${r.vibrate ? ", vibrate" : ""}.` })),
      el("div", { class: "goal-actions" },
        el("label", { class: "switch" }, toggle, el("span")),
        el("button", { type: "button", class: "secondary", text: "Edit", onclick: () => editReminder(r) }),
        el("button", {
          type: "button", class: "icon-btn", text: "✕", "aria-label": `Delete ${r.title}`,
          onclick: async () => {
            if (!confirm(`Delete “${r.title}”?`)) return;
            try { await api(`/api/reminders/${r.id}`, { method: "DELETE" }); await loadReminders(); } catch (e) { showToast(e.message); }
          }
        }))));
  });
  renderDashboard();
}

async function loadReminders() {
  try {
    reminderList = (await api("/api/reminders")).reminders || [];
  } catch (e) {
    showToast("Couldn't load reminders. " + e.message);
  }
  renderReminders();
  syncNativeAlarms();
  loadReminderHistory();
}

async function loadReminderHistory() {
  const box = $("reminderHistory");
  try {
    const { history } = await api("/api/reminders/history?days=14");
    box.replaceChildren();
    if (!history.length) { box.append(el("p", { class: "muted", text: "Your taken, snoozed and missed doses appear here." })); return; }
    const icons = { taken: "✅", snoozed: "😴", dismissed: "➖", missed: "⚠️" };
    history.slice(0, 40).forEach(h => box.append(el("div", { class: "history-item" },
      el("div", {}, el("strong", { text: h.title }), el("div", { class: "muted small", text: new Date(h.at * 1000).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) })),
      el("span", { text: `${icons[h.action] || ""} ${h.action[0].toUpperCase() + h.action.slice(1)}` }))));
  } catch (e) { /* offline */ }
}

function nextReminderToday() {
  const now = new Date(), hm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const wd = (now.getDay() + 6) % 7, t = todayStr();
  return reminderList
    .filter(r => r.enabled && r.time > hm && (r.days.includes(wd) || (!r.days.length && r.date === t)))
    .sort((a, b) => a.time.localeCompare(b.time))[0] || null;
}

/* ---------------- Android native alarms ---------------- */
async function syncNativeAlarms() {
  if (!Native.available) return;
  const alarms = reminderList.filter(r => r.enabled).map(r => {
    const [hour, minute] = r.time.split(":").map(Number);
    return {
      id: r.id, title: r.title, body: { medicine: "Time for your medicine 💊", exercise: "Time to move 🌿", appointment: "Appointment reminder 📅" }[r.kind] || "Reminder ✨",
      hour, minute,
      days: r.days.map(d => ((d + 1) % 7) + 1), // Python Mon=0 → Android Calendar Mon=2, Sun=1
      date: r.days.length ? null : r.date,
      ringtone: r.ringtone, vibrate: r.vibrate, snoozeMinutes: r.snooze_minutes, kind: r.kind
    };
  });
  try { await Native.plugin.scheduleAlarms({ alarms }); } catch (e) { showToast("Couldn't set phone alarms: " + e.message); }
}

async function syncNativeAlarmEvents() {
  if (!Native.available) return;
  try {
    const { events } = await Native.plugin.getAlarmEvents();
    for (const ev of events || []) {
      await api(`/api/reminders/${ev.id}/log`, { method: "POST", body: { action: ev.action, source: "android" } }).catch(() => {});
    }
    if (events && events.length) loadReminderHistory();
  } catch (e) { /* ignore */ }
}

/* ---------------- browser push ---------------- */
function urlBase64ToUint8Array(base64) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}

async function subscribePush() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) throw new Error("This browser doesn't support background notifications.");
  const { key } = await api("/api/push/public-key");
  if (!key) throw new Error("Background notifications aren't set up on the server yet (VAPID keys missing).");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Notifications are blocked. Allow them in your browser's site settings.");
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) });
  await api("/api/push/subscribe", { method: "POST", body: { subscription: sub.toJSON() } });
  pushActive = true;
}

async function checkPushActive() {
  pushActive = false;
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && await reg.pushManager.getSubscription();
    if (sub) { await api("/api/push/subscribe", { method: "POST", body: { subscription: sub.toJSON() } }); pushActive = true; }
  } catch (e) { pushActive = false; }
}

/* ---------------- setup status ---------------- */
async function refreshDeliveryStatus() {
  const list = $("deliveryStatus");
  list.replaceChildren();
  const row = (label, ok, okText = "On", badText = "Off") =>
    list.append(el("li", {}, el("span", { text: label }), el("span", { class: ok ? "ok-text" : "warn-text", text: ok ? okText : badText })));
  if (Native.available) {
    let p = {};
    try { p = await Native.plugin.checkAlarmPermissions(); } catch (e) { p = {}; }
    row("Notifications", p.notifications);
    row("Exact alarm times", p.exactAlarm);
    row("Full-screen alarm over lock screen", p.fullScreen);
    $("enableAlarmsBtn").hidden = p.notifications && p.exactAlarm && p.fullScreen;
    $("deliveryNote").textContent = "Alarms ring from your phone with your chosen ringtone, even if HerCare is closed or the phone restarts. If alarms are late, set HerCare's battery usage to “Unrestricted” in Android settings.";
  } else {
    await checkPushActive();
    row("Background notifications", pushActive);
    row("Ringing screen while HerCare is open", true, "On");
    $("enableAlarmsBtn").hidden = pushActive;
    $("deliveryNote").textContent = "In a browser, reminders arrive as notifications with vibration and Snooze / Taken buttons, even when this tab is closed. Browsers play the phone's notification sound, not a custom ringtone, and can't ring continuously. For full alarms with ringtones, install the HerCare Android app.";
  }
}

$("enableAlarmsBtn").addEventListener("click", async () => {
  try {
    if (Native.available) {
      const p = await Native.plugin.checkAlarmPermissions();
      if (!p.notifications) await Native.plugin.requestAlarmPermission({ which: "notifications" });
      else if (!p.exactAlarm) await Native.plugin.requestAlarmPermission({ which: "exactAlarm" });
      else if (!p.fullScreen) await Native.plugin.requestAlarmPermission({ which: "fullScreen" });
      setTimeout(refreshDeliveryStatus, 800);
    } else {
      await subscribePush();
      showToast("Background notifications are on.");
      refreshDeliveryStatus();
    }
  } catch (e) { showToast(e.message); }
});

/* ---------------- ringing screen (browser) ---------------- */
let ringing = null;

function showAlarm(r) {
  if (ringing) stopAlarm();
  ringing = r;
  const now = new Date();
  $("alarmClock").textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  $("alarmTitle").textContent = `${KIND_ICON[r.kind] || "⏰"} ${r.title}`;
  $("alarmBody").textContent = r.body || "";
  $("alarmSnooze").textContent = `Snooze ${r.snoozeMinutes || r.snooze_minutes || 10} min`;
  $("alarmTaken").textContent = r.kind === "medicine" ? "Taken ✓" : "Done ✓";
  $("alarmBackdrop").hidden = false;
  const tone = WEB_TONES[r.ringtone] ? r.ringtone : "chime";
  playToneOnce(tone);
  ringTimer = setInterval(() => {
    playToneOnce(tone);
    if (r.vibrate && navigator.vibrate) navigator.vibrate([500, 250, 500]);
  }, 1600);
  setTimeout(() => { if (ringing === r) answerAlarm("missed"); }, 2 * 60 * 1000);
  $("alarmTaken").focus();
}

function stopAlarm() {
  clearInterval(ringTimer);
  if (navigator.vibrate) navigator.vibrate(0);
  $("alarmBackdrop").hidden = true;
  ringing = null;
}

async function answerAlarm(action) {
  if (!ringing) return;
  const r = ringing;
  stopAlarm();
  try {
    await api(`/api/reminders/${r.id}/log`, { method: "POST", body: { action, source: "web" } });
    if (action === "snoozed") {
      showToast(`Snoozed for ${r.snoozeMinutes || r.snooze_minutes} minutes.`);
      if (!pushActive) setTimeout(() => showAlarm(r), (r.snoozeMinutes || r.snooze_minutes || 10) * 60000);
    }
    loadReminderHistory();
  } catch (e) { showToast(e.message); }
}
$("alarmTaken").addEventListener("click", () => answerAlarm("taken"));
$("alarmSnooze").addEventListener("click", () => answerAlarm("snoozed"));
$("alarmDismiss").addEventListener("click", () => answerAlarm("dismissed"));

/* Push arriving while the page is visible is forwarded here by the service worker. */
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("message", e => {
    if (e.data && e.data.type === "reminder") showAlarm(e.data.payload);
  });
}

/* Fallback when push isn't set up: ring from the open page at the reminder time. */
const firedLocally = new Set();
function localReminderCheck() {
  if (!session || pushActive || Native.available || ringing) return;
  const now = new Date(), hm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const wd = (now.getDay() + 6) % 7, t = todayStr();
  reminderList.forEach(r => {
    const key = `${r.id}|${t}|${hm}`;
    if (!r.enabled || r.time !== hm || firedLocally.has(key)) return;
    if (!(r.days.includes(wd) || (!r.days.length && r.date === t))) return;
    firedLocally.add(key);
    showAlarm({ ...r, snoozeMinutes: r.snooze_minutes });
  });
}
