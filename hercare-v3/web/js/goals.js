"use strict";
/* Daily goals + focus timer. On Android, blocked apps are covered by HerCare while a timer runs (like Regain). */

const CATEGORY_ICONS = { Exercise: "🌿", Habit: "✨", Study: "📖", "Self-care": "🌙" };
const GOAL_TEMPLATES = [
  { name: "Walk", icon: "🚶‍♀️", type: "minutes", target: 20, category: "Exercise" },
  { name: "Drink water", icon: "💧", type: "count", target: 8, unit: "glasses", category: "Habit" },
  { name: "Stretch or yoga", icon: "🧘‍♀️", type: "minutes", target: 10, category: "Exercise" },
  { name: "Study focus", icon: "📖", type: "minutes", target: 50, category: "Study" },
  { name: "Dance to a song", icon: "💃", type: "minutes", target: 5, category: "Exercise" },
  { name: "Balanced lunch", icon: "🥗", type: "check", target: 1, category: "Habit" },
  { name: "Phone down by 11 pm", icon: "🌙", type: "check", target: 1, category: "Self-care" }
];

function defaultGoals() { return GOAL_TEMPLATES.slice(0, 3).map(g => ({ ...g, id: newId() })); }
function todaysProgress() { return goalProgress[todayStr()] || {}; }
function pruneByDate(obj, days) { const c = addDays(todayStr(), -days); Object.keys(obj).forEach(d => { if (d < c) delete obj[d]; }); }
function allGoalsDone(prog) { return goals.length > 0 && goals.every(g => (prog[g.id] || 0) >= g.target); }

function bumpGoal(id, amount) {
  const t = todayStr();
  const prog = { ...todaysProgress() };
  const wasDone = Boolean(prog.__done);
  prog[id] = Math.max(0, (prog[id] || 0) + amount);
  prog.__done = allGoalsDone(prog);
  goalProgress[t] = prog;
  pruneByDate(goalProgress, 120);
  save("goalProgress", goalProgress);
  renderGoals();
  renderDashboard();
  if (prog.__done && !wasDone) showToast("All of today's goals done 🎉");
}

function streak() {
  let d = todayStr();
  if (!(goalProgress[d] && goalProgress[d].__done)) d = addDays(d, -1);
  let n = 0;
  while (goalProgress[d] && goalProgress[d].__done) { n++; d = addDays(d, -1); }
  return n;
}

function renderGoals() {
  const prog = todaysProgress(), list = $("goalList");
  list.replaceChildren();
  if (!goals.length) list.append(el("p", { class: "muted", text: "No goals yet. Add one below, something you could still do on a tired day." }));
  let done = 0;
  goals.forEach(g => {
    const v = prog[g.id] || 0, complete = v >= g.target;
    if (complete) done++;
    const pct = Math.min(100, (v / g.target) * 100);
    const text = g.type === "minutes" ? `${v} of ${g.target} min` : g.type === "count" ? `${v} of ${g.target} ${g.unit || ""}`.trim() : complete ? "Done" : "Not done yet";
    const actions = el("div", { class: "goal-actions" });
    if (g.type === "minutes") {
      actions.append(
        el("button", { type: "button", text: complete ? "Go again" : "Start", onclick: () => startFocus(g.id, Math.max(5, g.target - v)) }),
        el("button", { type: "button", class: "secondary", text: "+5", "aria-label": `Add 5 minutes to ${g.name}`, onclick: () => bumpGoal(g.id, 5) }));
    } else if (g.type === "count") {
      actions.append(
        el("button", { type: "button", class: "secondary", text: "−", "aria-label": `Remove one from ${g.name}`, onclick: () => bumpGoal(g.id, -1) }),
        el("button", { type: "button", text: "+1", "aria-label": `Add one to ${g.name}`, onclick: () => bumpGoal(g.id, 1) }));
    } else {
      actions.append(el("button", { type: "button", class: complete ? "secondary" : "", text: complete ? "Undo" : "Mark done", onclick: () => bumpGoal(g.id, complete ? -v : 1) }));
    }
    actions.append(el("button", { type: "button", class: "icon-btn", text: "✕", "aria-label": `Remove goal ${g.name}`, onclick: () => removeGoal(g.id) }));
    list.append(el("div", { class: "goal" + (complete ? " done" : "") },
      el("div", { class: "goal-icon", text: complete ? "✓" : g.icon }),
      el("div", {}, el("div", { class: "goal-name", text: g.name }), el("div", { class: "muted small", text }),
        el("div", { class: "progress thin" }, el("div", { style: `width:${pct}%` }))),
      actions));
  });
  $("goalsBar").style.width = (goals.length ? (done / goals.length) * 100 : 0) + "%";
  $("goalsSummary").textContent = !goals.length ? "Set a small daily target to get started."
    : done === goals.length ? "Everything done for today. Well done 💗" : `${done} of ${goals.length} done. Keep going at your own pace.`;
  $("streakBadge").textContent = `🔥 ${plural(streak(), "day")}`;
  $("streakBadge").title = "Days in a row with every goal completed";
  const fs = focusStats[todayStr()];
  $("focusToday").textContent = fs && fs.minutes
    ? `Today: ${fs.minutes} min focused in ${plural(fs.sessions, "session")}${fs.distractions ? `, ${plural(fs.distractions, "distraction")} blocked or noticed` : ""}.`
    : "No focus sessions yet today.";
}

function removeGoal(id) {
  const g = goals.find(x => x.id === id);
  if (!g || !confirm(`Remove “${g.name}” from your daily goals?`)) return;
  goals = goals.filter(x => x.id !== id);
  save("goals", goals);
  const prog = { ...todaysProgress() };
  delete prog[id];
  prog.__done = allGoalsDone(prog);
  goalProgress[todayStr()] = prog;
  save("goalProgress", goalProgress);
  renderGoals();
  renderDashboard();
}

function addGoal(g) {
  if (goals.some(x => x.name.toLowerCase() === g.name.toLowerCase())) { showToast(`“${g.name}” is already in your goals.`); return; }
  goals.push({ ...g, id: newId() });
  save("goals", goals);
  const prog = { ...todaysProgress() };
  prog.__done = allGoalsDone(prog);
  goalProgress[todayStr()] = prog;
  save("goalProgress", goalProgress);
  renderGoals();
  renderDashboard();
  showToast(`Added “${g.name}”.`);
}

GOAL_TEMPLATES.forEach(t => $("goalTemplates").append(el("button", { type: "button", class: "chip", text: `${t.icon} ${t.name}`, onclick: () => addGoal(t) })));

function syncGoalForm() {
  const type = $("goalType").value;
  $("goalTargetWrap").hidden = type === "check";
  $("goalUnitWrap").hidden = type !== "count";
  $("goalTarget").max = type === "minutes" ? "600" : "50";
}
$("goalType").addEventListener("change", syncGoalForm);
$("goalForm").addEventListener("submit", e => {
  e.preventDefault();
  const type = $("goalType").value;
  const target = type === "check" ? 1 : Math.round(Number($("goalTarget").value));
  const max = type === "minutes" ? 600 : 50;
  if (!target || target < 1 || target > max) { showToast(`Set a target between 1 and ${max}.`); return; }
  const category = $("goalCategory").value;
  addGoal({ name: $("goalName").value.trim(), icon: CATEGORY_ICONS[category], type, target, unit: type === "count" ? ($("goalUnit").value.trim() || "times") : undefined, category });
  $("goalForm").reset();
  syncGoalForm();
});

/* ---------------- app blocker (Android) ---------------- */
let blockerEnabled = false;

async function refreshBlockerStatus() {
  const native = Native.available;
  $("nativeBlocker").hidden = !native;
  $("webBlocker").hidden = native;
  $("blockerModeText").textContent = native
    ? "While it runs, opening a blocked app brings you straight back to HerCare."
    : "HerCare notices if you leave during a session.";
  if (!native) return;
  try {
    blockerEnabled = (await Native.plugin.isBlockerEnabled()).enabled;
  } catch (e) { blockerEnabled = false; }
  $("blockerStatus").textContent = blockerEnabled ? "On" : "Off";
  $("blockerStatus").className = blockerEnabled ? "ok-text" : "warn-text";
  $("enableBlockerBtn").hidden = blockerEnabled;
}

$("enableBlockerBtn").addEventListener("click", () => {
  openModal(box => box.append(
    el("h2", { id: "modalTitle", text: "Turn on the app blocker" }),
    el("p", { text: "HerCare uses Android's Accessibility permission only to see which app is open during a focus session, so it can cover the apps you chose to block. It doesn't read what's on your screen, your messages or your passwords, and nothing is sent anywhere." }),
    el("p", { text: "On the next screen, tap “Installed apps” (or “Downloaded apps”), choose HerCare, and switch it on." }),
    el("div", { class: "row-btns" },
      el("button", { type: "button", text: "Open settings", onclick: () => { closeModal(); Native.plugin.openBlockerSettings(); } }),
      el("button", { type: "button", class: "secondary", text: "Not now", onclick: closeModal }))));
});

$("pickAppsBtn").addEventListener("click", async () => {
  let apps = [];
  try { apps = (await Native.plugin.listApps()).apps || []; } catch (e) { showToast("Couldn't load your apps."); return; }
  const chosen = new Set(blocklist.filter(b => b.pkg).map(b => b.pkg));
  openModal(box => {
    const search = el("input", { type: "search", placeholder: "Search apps", "aria-label": "Search apps" });
    const list = el("div", { class: "app-list" });
    const draw = () => {
      const q = search.value.toLowerCase();
      list.replaceChildren(...apps.filter(a => a.label.toLowerCase().includes(q)).map(a => {
        const cb = el("input", { type: "checkbox" });
        cb.checked = chosen.has(a.packageName);
        cb.addEventListener("change", () => { if (cb.checked) chosen.add(a.packageName); else chosen.delete(a.packageName); });
        return el("label", {}, cb, a.label);
      }));
    };
    search.addEventListener("input", draw);
    draw();
    box.append(el("h2", { id: "modalTitle", text: "Apps to block during focus" }), search, list,
      el("div", { class: "row-btns" }, el("button", {
        type: "button", text: "Save",
        onclick: () => {
          blocklist = apps.filter(a => chosen.has(a.packageName)).map(a => ({ label: a.label, pkg: a.packageName }));
          save("blocklist", blocklist);
          renderBlocklist();
          closeModal();
        }
      }), el("button", { type: "button", class: "secondary", text: "Cancel", onclick: closeModal })));
  });
});

function renderBlocklist() {
  const box = $("blockChips");
  box.replaceChildren();
  const shown = Native.available ? blocklist.filter(b => b.pkg) : blocklist;
  if (!shown.length) box.append(el("span", { class: "muted small", text: "No apps chosen yet." }));
  shown.forEach(b => box.append(el("button", {
    type: "button", class: "chip", text: `${b.label} ✕`, "aria-label": `Remove ${b.label}`,
    onclick: () => { blocklist = blocklist.filter(x => x !== b); save("blocklist", blocklist); renderBlocklist(); }
  })));
}
$("blockForm").addEventListener("submit", e => {
  e.preventDefault();
  const label = $("blockInput").value.trim();
  if (!label || blocklist.some(b => b.label.toLowerCase() === label.toLowerCase())) return;
  blocklist.push({ label });
  save("blocklist", blocklist);
  $("blockInput").value = "";
  renderBlocklist();
});

/* ---------------- focus session ---------------- */
const FOCUS_CIRC = 2 * Math.PI * 120;
let focus = null, focusTimer = null, wakeLock = null;

async function requestWakeLock() {
  try { if ("wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen"); } catch (e) { wakeLock = null; }
}
function releaseWakeLock() { if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; } }

async function startFocus(goalId, minutes) {
  if (focus) return;
  const g = goals.find(x => x.id === goalId);
  const blockedPkgs = blocklist.filter(b => b.pkg).map(b => b.pkg);
  const useNative = Native.available && blockedPkgs.length > 0;
  if (Native.available && blockedPkgs.length && !blockerEnabled) {
    await refreshBlockerStatus();
    if (!blockerEnabled) showToast("App blocker is off, so apps won't be blocked. Turn it on in Goals & focus.");
  }
  focus = {
    goalId: g ? g.id : null, title: g ? `${g.icon} ${g.name}` : "Focus session",
    totalMs: minutes * 60000, remainingMs: minutes * 60000, endAt: Date.now() + minutes * 60000,
    paused: false, distractions: 0, strict: $("strictMode").checked, leftAt: null, native: useNative
  };
  if (useNative) {
    try { await Native.plugin.startFocus({ endsAt: focus.endAt, title: focus.title, blocked: blockedPkgs }); }
    catch (e) { focus.native = false; }
  }
  const names = (useNative ? blocklist.filter(b => b.pkg) : blocklist).map(b => b.label);
  $("focusTitle").textContent = focus.title;
  $("focusMsg").textContent = focus.native ? "Blocked apps will send you straight back here until the timer ends." : "Stay with it. Everything else can wait.";
  $("focusBlocked").hidden = !names.length;
  $("focusBlocked").textContent = names.length ? `Not now: ${names.join(", ")}` : "";
  $("focusDist").textContent = focus.strict && !focus.native ? "Strict mode is on. Leaving HerCare pauses your timer." : "";
  $("focusPauseBtn").textContent = "Pause";
  $("focusOverlay").hidden = false;
  document.body.classList.add("no-scroll");
  requestWakeLock();
  drawFocus();
  focusTimer = setInterval(tickFocus, 250);
  $("focusPauseBtn").focus();
}

function drawFocus() {
  const s = Math.ceil(focus.remainingMs / 1000), label = `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
  $("focusTime").textContent = label;
  $("focusArc").style.strokeDashoffset = String(FOCUS_CIRC * (focus.remainingMs / focus.totalMs));
  document.title = `${label} left, HerCare focus`;
}
function tickFocus() {
  if (!focus || focus.paused) return;
  focus.remainingMs = Math.max(0, focus.endAt - Date.now());
  drawFocus();
  if (focus.remainingMs <= 0) finishFocus(true);
}
async function pauseFocus() {
  focus.remainingMs = Math.max(0, focus.endAt - Date.now());
  focus.paused = true;
  $("focusPauseBtn").textContent = "Resume";
  if (focus.native) Native.plugin.stopFocus().catch(() => {});
}
async function resumeFocus() {
  focus.paused = false;
  focus.endAt = Date.now() + focus.remainingMs;
  $("focusPauseBtn").textContent = "Pause";
  if (focus.native) Native.plugin.startFocus({ endsAt: focus.endAt, title: focus.title, blocked: blocklist.filter(b => b.pkg).map(b => b.pkg) }).catch(() => {});
}

$("focusPauseBtn").addEventListener("click", () => {
  if (!focus) return;
  if (focus.paused) { resumeFocus(); $("focusMsg").textContent = "Back to it. You've got this."; }
  else { pauseFocus(); $("focusMsg").textContent = "Paused. Blocking is off until you resume."; }
});
$("focusEndBtn").addEventListener("click", () => {
  if (!focus) return;
  const left = focus.paused ? focus.remainingMs : Math.max(0, focus.endAt - Date.now());
  const mins = Math.floor((focus.totalMs - left) / 60000);
  if (confirm(`End this session? ${plural(mins, "minute")} will be counted.`)) finishFocus(false);
});

document.addEventListener("visibilitychange", () => {
  if (!focus || focus.native) return;
  if (document.hidden) {
    focus.distractions++;
    focus.leftAt = Date.now();
    if (focus.strict && !focus.paused) { pauseFocus(); focus.autoPaused = true; }
  } else {
    requestWakeLock();
    const away = focus.leftAt ? Math.round((Date.now() - focus.leftAt) / 1000) : 0;
    const awayText = away >= 60 ? plural(Math.round(away / 60), "minute") : plural(away, "second");
    $("focusMsg").textContent = focus.autoPaused
      ? `Your timer paused while you were away for ${awayText}. Tap Resume when you're ready.`
      : `You stepped away for ${awayText}. Let's get back to it.`;
    focus.autoPaused = false;
    $("focusDist").textContent = `Left HerCare ${plural(focus.distractions, "time")} this session.`;
  }
});

function chime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25].forEach(t => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 660;
      g.gain.setValueAtTime(0.2, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.4);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.4);
    });
  } catch (e) { /* optional */ }
}

async function finishFocus(completed) {
  clearInterval(focusTimer);
  releaseWakeLock();
  if (!focus.paused) focus.remainingMs = Math.max(0, focus.endAt - Date.now());
  const minutes = completed ? Math.round(focus.totalMs / 60000) : Math.floor((focus.totalMs - focus.remainingMs) / 60000);
  if (focus.native) {
    try { focus.distractions += (await Native.plugin.focusStatus()).attempts || 0; } catch (e) { /* ignore */ }
    Native.plugin.stopFocus().catch(() => {});
  }
  const t = todayStr(), fs = focusStats[t] || { minutes: 0, sessions: 0, distractions: 0 };
  fs.minutes += minutes;
  if (minutes > 0) fs.sessions++;
  fs.distractions += focus.distractions;
  focusStats[t] = fs;
  pruneByDate(focusStats, 120);
  save("focusStats", focusStats);
  const goalId = focus.goalId;
  focus = null;
  $("focusOverlay").hidden = true;
  document.body.classList.remove("no-scroll");
  document.title = ORIGINAL_TITLE;
  if (goalId && minutes > 0) bumpGoal(goalId, minutes); else { renderGoals(); renderDashboard(); }
  if (completed) {
    chime();
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    showToast(`Session complete. ${plural(minutes, "minute")} added 🎉`);
  } else showToast(minutes ? `Session ended. ${plural(minutes, "minute")} counted.` : "Session ended.");
}

document.querySelectorAll("[data-focus]").forEach(b => b.addEventListener("click", () => startFocus(null, Number(b.dataset.focus))));
$("strictMode").addEventListener("change", () => { settings.strictFocus = $("strictMode").checked; save("settings", settings); });

$("barrier").addEventListener("change", () => {
  const tips = {
    time: "Attach a two-minute version of your goal to something you already do, like the break between classes.",
    energy: "Pick a smaller version, or rest. Low energy is a reason to be kind to yourself, not to feel guilty.",
    motivation: "Make the first step tiny. You don't need to feel motivated before you begin; start a 5-minute timer.",
    pain: "Don't force exercise through significant pain. If pain affects your daily life, talk to a doctor.",
    forget: "Add an exercise alarm in Medicine & alarms, or link the goal to an existing routine."
  };
  const key = $("barrier").value;
  $("barrierTip").hidden = !key;
  $("barrierTip").textContent = tips[key] || "";
});
