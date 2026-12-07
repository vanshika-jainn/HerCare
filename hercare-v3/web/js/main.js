"use strict";
/* Start-up, session, dashboard and privacy. Loaded last. */

function renderDashboard() {
  if (!session) return;
  const name = firstName();
  $("helloName").textContent = name ? `Hello, ${name} 💗` : "Hello, beautiful soul 💗";
  const st = cycleStatus();
  $("heroCycleLine").textContent = lastStart() ? `${st.big}. ${st.line}` : "Log your period to see where you are in your cycle.";
  $("dashCycle").textContent = lastStart() ? st.big : "Not set";
  $("dashCycleSub").textContent = lastStart() ? (st.phase ? PHASE_NAMES[st.phase] : st.small) : "Log your period to see predictions.";

  const prog = todaysProgress();
  const done = goals.filter(g => (prog[g.id] || 0) >= g.target).length;
  $("dashGoals").textContent = `${done} / ${goals.length}`;
  $("dashGoalsBar").style.width = (goals.length ? (done / goals.length) * 100 : 0) + "%";
  const s = streak();
  $("dashStreak").textContent = s ? `🔥 ${plural(s, "day")} in a row` : "Complete all goals to start a streak.";

  const next = nextReminderToday();
  $("dashReminder").textContent = next ? next.time : "None today";
  $("dashReminderSub").textContent = next ? `${KIND_ICON[next.kind] || ""} ${next.title}` : "Add medicines in Medicine & alarms.";

  const [title, text] = dailyInsight();
  $("dashInsight").replaceChildren(el("h3", { text: "✨ " + title }), el("p", { text }),
    el("button", { type: "button", class: "secondary", text: "Log today", onclick: () => { showPage("period"); openDaySheet(todayStr()); } }));

  $("privacyMode").textContent = session.anonymous
    ? "You're using HerCare without an account. Your entries are saved on this device and on the HerCare server under an anonymous ID. If you clear this browser or uninstall the app, you can't get them back."
    : "You're signed in. Your entries are saved on this device and synced to the HerCare server under your account, so you can use them on other devices.";
}

function renderAll() {
  $("strictMode").checked = Boolean(settings.strictFocus);
  renderCycle();
  renderSymptomHistory();
  renderGoals();
  renderBlocklist();
  renderNutrition();
  renderDashboard();
}

async function startSession(user) {
  session = user;
  $("authScreen").hidden = true;
  $("appShell").hidden = false;
  $("userName").textContent = user.anonymous ? "Guest" : (user.name || "You");
  setSync("Syncing…");
  await restoreFromServer();
  loadState();
  if (settings.name && user.anonymous) $("userName").textContent = settings.name;
  renderAll();
  resetChat();
  showPage("dashboard");
  fillToneSelect();
  loadReminders();
  refreshBlockerStatus();
  checkPushActive();
  syncNativeAlarmEvents();
  conversationsLoaded = false;
  aiStatus = null;
  checkAiStatus();
  if (!settings.onboarded) startOnboarding();
}

async function handleUser(user) {
  if (user) {
    if (session && session.uid === user.uid) return;
    await startSession(user);
  } else {
    showAuthScreen();
  }
}
authListener = handleUser;

$("signOutBtn").addEventListener("click", async () => {
  if (focus) await finishFocus(false);
  closeSheet();
  stopAlarm();
  if (session && session.anonymous && !confirm("You're not signed in with an account. Signing out means you can't get this data back on this device. Sign out anyway?")) return;
  await Auth.signOut();
});

/* ---------------- privacy ---------------- */
function clearDeviceCopy() {
  const prefix = storeKey("");
  Object.keys(localStorage).filter(k => k.startsWith(prefix)).forEach(k => localStorage.removeItem(k));
}

$("clearDeviceBtn").addEventListener("click", async () => {
  if (!confirm("Remove HerCare data stored on this device? Your synced data stays on the server and returns next time you open HerCare.")) return;
  clearDeviceCopy();
  showToast("This device's copy is cleared.");
});

$("clearServerBtn").addEventListener("click", async () => {
  if (!confirm("Delete all your HerCare data, including cycle logs, chats and reminders, from the server and this device? This can't be undone.")) return;
  try {
    await api("/api/me", { method: "DELETE" });
    if (Native.available) await Native.plugin.scheduleAlarms({ alarms: [] }).catch(() => {});
    clearDeviceCopy();
    showToast("All your HerCare data is deleted.");
    settings = {};
    await Auth.signOut();
  } catch (e) {
    showToast("Couldn't reach the server, so nothing was deleted. Try again.");
  }
});

/* ---------------- start ---------------- */
syncGoalForm();
syncRepeat();
renderConditions();
renderPcosQuiz();

if ("serviceWorker" in navigator && location.protocol.startsWith("http") && !Native.isApp) {
  navigator.serviceWorker.register("sw.js?api=" + encodeURIComponent(API_BASE)).catch(() => {});
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden || !session) return;
  syncNativeAlarmEvents();
  renderDashboard();
  if ($("goals").classList.contains("active")) refreshBlockerStatus();
  if ($("reminders").classList.contains("active")) refreshDeliveryStatus();
});

setInterval(localReminderCheck, 15000);

(async () => {
  try {
    serverInfo = await fetch(API_BASE + "/api/health").then(r => r.json());
  } catch (e) {
    serverInfo = null;
  }
  try {
    await Auth.init(handleUser);
  } catch (e) {
    showAuthScreen();
    authError(e);
  }
  if (!session) showAuthScreen();
  if (!serverInfo) {
    $("authError").textContent = "Can't reach the HerCare server. Start the backend (python app.py in the backend folder) and open http://127.0.0.1:5000.";
  } else if (serverInfo.auth_mode === "firebase" && Auth.mode === "dev") {
    $("authError").textContent = "The server expects Firebase sign-in. Add your Firebase config in index.html, or set AUTH_MODE=dev in backend/.env for testing.";
  } else if (serverInfo.auth_mode === "dev" && Auth.mode !== "dev") {
    $("authError").textContent = "The server is in test mode (AUTH_MODE=dev) but this page uses Firebase. Set AUTH_MODE=firebase in backend/.env.";
  }
})();
