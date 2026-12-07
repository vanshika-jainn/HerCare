"use strict";
/* Cycle tracker modelled on Flo: onboarding, cycle ring, predictions, daily logs, insights. */

const FLOWS = ["Spotting", "Light", "Medium", "Heavy"];
const SYMPTOMS = ["Cramps", "Headache", "Bloating", "Acne", "Fatigue", "Tender breasts", "Backache", "Cravings", "Nausea", "Trouble sleeping", "Constipation", "Diarrhoea"];
const MOODS = ["Calm", "Happy", "Energetic", "Sensitive", "Sad", "Irritable", "Anxious", "Low"];
const PAIN = ["None", "Mild", "Moderate", "Severe"];
const DISCHARGE = ["None", "Sticky", "Creamy", "Egg white", "Watery", "Unusual"];
const OV_TEST = ["Positive", "Negative"];
const PREG_TEST = ["Positive", "Negative", "Faint line"];

let calendarView = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let editMode = false;
let editSet = new Set();

/* ---------------- calculations ---------------- */
function sortedPeriodLogs() { return [...periodLogs].sort((a, b) => a.start.localeCompare(b.start)); }

function loggedPeriodDates() {
  const dates = new Set();
  periodLogs.forEach(log => {
    for (let d = log.start, n = 0; d <= log.end && n < 30; d = addDays(d, 1), n++) dates.add(d);
  });
  return dates;
}

function rangesFromSet(set) {
  const out = [];
  [...set].sort().forEach(d => {
    const last = out[out.length - 1];
    if (last && addDays(last.end, 1) === d) last.end = d;
    else out.push({ start: d, end: d });
  });
  return out;
}

function cycleLengths() {
  const starts = sortedPeriodLogs().map(l => l.start);
  const out = [];
  for (let i = 1; i < starts.length; i++) {
    const days = dayDifference(starts[i - 1], starts[i]);
    if (days >= 15 && days <= 90) out.push(days);
  }
  return out;
}

function getCycleLength() {
  const l = cycleLengths().filter(n => n <= 60).slice(-6);
  if (l.length) return Math.round(avg(l));
  return settings.typicalCycle || 28;
}

function getPeriodLength() {
  const l = periodLogs.map(p => dayDifference(p.start, p.end) + 1).filter(n => n >= 2 && n <= 12);
  if (l.length) return Math.round(avg(l.slice(-6)));
  return settings.typicalPeriod || 5;
}

function lastStart() {
  const t = todayStr();
  const logs = sortedPeriodLogs().filter(l => l.start <= t);
  return logs.length ? logs[logs.length - 1].start : null;
}

function predictedStarts(count = 6) {
  const last = lastStart();
  if (!last) return [];
  const L = getCycleLength();
  let s = addDays(last, L);
  if (s < todayStr()) return [];
  const out = [];
  for (let i = 0; i < count; i++) { out.push(s); s = addDays(s, L); }
  return out;
}

function cycleContext(date) {
  const starts = [...sortedPeriodLogs().map(l => l.start), ...predictedStarts()].filter(s => s <= date).sort();
  if (!starts.length) return null;
  const start = starts[starts.length - 1];
  return { start, day: dayDifference(start, date) + 1, L: getCycleLength(), predicted: !periodLogs.some(l => l.start === start) };
}

function dayType(date, logged) {
  if (logged.has(date)) return "period";
  const ctx = cycleContext(date);
  if (!ctx) return null;
  if (ctx.predicted && ctx.day <= getPeriodLength() && date > todayStr()) return "predicted";
  if (ctx.day > ctx.L) return null;
  const ov = ctx.L - 14;
  if (ctx.day === ov) return "ovulation";
  if (ctx.day >= Math.max(1, ov - 5) && ctx.day <= ov + 1) return "fertile";
  return null;
}

function phaseKey(day, L) {
  const ov = L - 14;
  if (day <= getPeriodLength()) return "menstrual";
  if (day < ov - 5) return "follicular";
  if (day <= ov + 1) return "fertile";
  if (day <= L) return "luteal";
  return "late";
}
const PHASE_NAMES = {
  menstrual: "Menstrual phase", follicular: "Follicular phase", fertile: "Fertile window (estimate)",
  luteal: "Luteal phase", late: "Cycle running longer than usual"
};

function cycleStatus() {
  const t = todayStr();
  const last = lastStart();
  if (!last) {
    return { big: "Hello", small: "Log your last period", line: "Tap “Period started today”, or use “Edit period dates” to add your last period.", phase: null, day: null };
  }
  const L = getCycleLength();
  const day = dayDifference(last, t) + 1;
  if (loggedPeriodDates().has(t)) {
    return { big: `Period: day ${day}`, small: "Logged", line: "Take it easy if you need to. Tap “Log symptoms” to note flow, pain and mood.", phase: "menstrual", day };
  }
  const next = addDays(last, L);
  const until = dayDifference(t, next);
  if (until < 0) {
    return { big: `Late by ${plural(-until, "day")}`, small: `Cycle day ${day}`,
      line: "Log your period when it starts. Stress, illness, travel and hormonal conditions can all delay a period. If you could be pregnant, a home test can help.",
      phase: "late", day };
  }
  if (until === 0) return { big: "Period may start today", small: `Cycle day ${day}`, line: "Your period is predicted for today.", phase: phaseKey(day, L), day };
  return { big: `Period in ${plural(until, "day")}`, small: `Cycle day ${day}`,
    line: `Next period predicted for ${displayDate(next)}, based on a ${L}-day cycle.`, phase: phaseKey(day, L), day };
}

/* Flo-style daily insight for the current phase plus what was logged today. */
function dailyInsight() {
  const st = cycleStatus();
  const today = dayLogs[todayStr()] || {};
  const tips = {
    menstrual: ["Your period", "Iron-rich foods (dal, leafy greens, eggs if you eat them) help replace what you lose. A heat pad and gentle stretching can ease cramps. Rest if you need it."],
    follicular: ["Energy often rises now", "Oestrogen is climbing after your period. Many people feel more energetic, so it's a good time for a longer walk or a new workout."],
    fertile: ["Fertile window (estimate)", "Pregnancy is more likely around now. You might notice clearer, stretchy discharge. Calendar estimates aren't reliable contraception."],
    luteal: ["Before your period", "Progesterone rises after ovulation. Bloating, cravings, tender breasts or mood changes are common. Regular meals, sleep and movement can help."],
    late: ["Your period is late", "Stress, travel, illness, weight changes, thyroid problems and PCOS can all delay periods. If you could be pregnant, take a home test. See a doctor if you've had no period for 3 months."]
  };
  if (!st.phase) return ["Welcome to your cycle", "Log your last period and HerCare will predict your next one, your fertile window and your phases. Each day you log symptoms, predictions and insights get more personal."];
  let [title, text] = tips[st.phase];
  const extra = [];
  if ((today.symptoms || []).includes("Cramps") || today.pain === "Severe" || today.pain === "Moderate") extra.push("You logged pain today. If it stops you from doing daily things, that's worth a doctor visit.");
  if ((today.symptoms || []).includes("Fatigue")) extra.push("Feeling tired? If it lasts, ask your doctor to check haemoglobin and thyroid levels.");
  if (today.flow === "Heavy") extra.push("Heavy flow: change products often and watch for dizziness. Soaking a pad every hour for several hours needs urgent care.");
  if (extra.length) text += " " + extra.join(" ");
  return [title, text];
}

/* ---------------- rendering ---------------- */
function renderRing() {
  const L = getCycleLength(), P = getPeriodLength(), ov = L - 14;
  const R = 120, C = 150, W = 20, circ = 2 * Math.PI * R;
  const arc = (a, b, color) => `<circle cx="${C}" cy="${C}" r="${R}" fill="none" stroke="${color}" stroke-width="${W}"
    stroke-dasharray="${(((b - a + 1) / L) * circ).toFixed(2)} ${circ.toFixed(2)}"
    stroke-dashoffset="${(-((a - 1) / L) * circ).toFixed(2)}" transform="rotate(-90 ${C} ${C})"/>`;
  let html = `<circle cx="${C}" cy="${C}" r="${R}" fill="none" stroke="#f5e6ee" stroke-width="${W}"/>`;
  if (lastStart()) {
    html += arc(1, P, "#ec6f9a") + arc(Math.max(1, ov - 5), ov + 1, "#d9ccff") + arc(ov, ov, "#7864a8");
    const st = cycleStatus();
    if (st.day && st.day <= L) {
      const a = ((st.day - 0.5) / L) * 2 * Math.PI - Math.PI / 2;
      html += `<circle cx="${(C + R * Math.cos(a)).toFixed(1)}" cy="${(C + R * Math.sin(a)).toFixed(1)}" r="14" fill="#fff" stroke="#b9507b" stroke-width="5"/>`;
    }
  }
  $("cycleRing").innerHTML = html;
}

function renderStatus() {
  const st = cycleStatus();
  $("ringBig").textContent = st.big;
  $("ringSmall").textContent = st.small;
  $("cycleLine").textContent = st.line;
  $("phaseChip").hidden = !st.phase;
  $("phaseChip").textContent = st.phase ? PHASE_NAMES[st.phase] : "";
  const t = todayStr(), logged = loggedPeriodDates(), btn = $("quickLogBtn");
  if (logged.has(t)) { btn.textContent = "Period ended? Edit dates"; btn.dataset.mode = "edit"; }
  else { btn.textContent = logged.has(addDays(t, -1)) ? "Period continues today" : "Period started today"; btn.dataset.mode = "log"; }
  const [title, text] = dailyInsight();
  $("cycleInsight").replaceChildren(el("h3", { text: "✨ " + title }), el("p", { text }));
}

function renderWeekStrip() {
  const strip = $("weekStrip");
  strip.replaceChildren();
  const t = todayStr(), logged = loggedPeriodDates();
  for (let i = -3; i <= 3; i++) {
    const d = addDays(t, i);
    const type = dayType(d, logged);
    const wd = localDate(d).toLocaleDateString(undefined, { weekday: "short" });
    strip.append(el("button", {
      type: "button",
      class: ["week-day", type ? type + "-day" : "", d === t ? "is-today" : ""].join(" "),
      "aria-label": displayDate(d), onclick: () => openDaySheet(d)
    }, el("span", { text: d === t ? "Today" : wd }), el("span", { class: "wd-num", text: String(localDate(d).getDate()) })));
  }
}

function hasLog(date) {
  const e = dayLogs[date];
  return Boolean(e && Object.keys(e).some(k => {
    const v = e[k];
    return Array.isArray(v) ? v.length : v && v !== "None";
  }));
}

function renderCalendar() {
  const y = calendarView.getFullYear(), m = calendarView.getMonth();
  $("monthLabel").textContent = calendarView.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const grid = $("calendarGrid");
  grid.replaceChildren();
  ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].forEach(d => grid.append(el("div", { class: "weekday", text: d })));
  const offset = (new Date(y, m, 1).getDay() + 6) % 7;
  for (let i = 0; i < offset; i++) grid.append(el("div"));
  const total = new Date(y, m + 1, 0).getDate(), logged = loggedPeriodDates(), t = todayStr();
  const marks = { period: "Period", predicted: "Predicted", fertile: "Fertile*", ovulation: "Ovulation*" };
  for (let d = 1; d <= total; d++) {
    const date = `${y}-${pad(m + 1)}-${pad(d)}`;
    const type = editMode ? (editSet.has(date) ? "period" : null) : dayType(date, logged);
    const cls = ["calendar-day"];
    if (type) cls.push(type + "-day");
    if (date === t) cls.push("today");
    if (date > t) cls.push("future");
    if (!editMode && hasLog(date)) cls.push("has-log");
    if (editMode) cls.push("editing");
    grid.append(el("button", {
      type: "button", class: cls.join(" "),
      "aria-label": displayDate(date) + (type ? ", " + marks[type].replace("*", " (estimate)") : ""),
      "aria-pressed": editMode ? String(editSet.has(date)) : null,
      onclick: () => onDayClick(date)
    }, el("span", { class: "day-num", text: String(d) }), type ? el("span", { class: "day-mark", text: marks[type] }) : null));
  }
}

function onDayClick(date) {
  if (editMode) {
    if (date > todayStr()) { showToast("You can mark days up to today."); return; }
    if (editSet.has(date)) editSet.delete(date); else editSet.add(date);
    renderCalendar();
    return;
  }
  openDaySheet(date);
}

function metric(label, value) {
  return el("div", { class: "metric" }, el("div", { class: "metric-value", text: value }), el("div", { class: "metric-label", text: label }));
}

function renderInsights() {
  const lens = cycleLengths();
  $("insightMetrics").replaceChildren(
    metric("Average cycle", lens.length ? plural(getCycleLength(), "day") : `${getCycleLength()} days (your estimate)`),
    metric("Average period", periodLogs.length ? plural(getPeriodLength(), "day") : `${getPeriodLength()} days (your estimate)`),
    metric("Cycles tracked", String(lens.length))
  );
  const notes = $("insightNotes");
  notes.replaceChildren();
  if (!lens.length) { notes.append(el("p", { class: "muted", text: "Log at least two periods to see your own averages." })); return; }
  const min = Math.min(...lens), max = Math.max(...lens);
  notes.append(el("p", { class: "muted", text: lens.length > 1 ? `Your cycles ranged from ${min} to ${max} days.` : `Your last cycle was ${min} days.` }));
  if (lens.some(l => l < 21 || l > 35) || max - min > 7) {
    notes.append(el("div", { class: "notice", text: "Some of your cycles are shorter than 21 days, longer than 35 days, or vary by more than a week. That can have many causes, including stress, thyroid changes or PCOS. It's worth mentioning to a doctor; your doctor report in MiniDoc can help." }));
  } else {
    notes.append(el("p", { class: "muted", text: "Your cycles are within the usual 21–35 day range." }));
  }
}

function renderCycleChart() {
  const box = $("cycleChart");
  box.replaceChildren();
  const logs = sortedPeriodLogs();
  if (logs.length < 2) { box.append(el("p", { class: "muted", text: "Your cycle history appears after you log two periods." })); return; }
  const rows = [];
  for (let i = 1; i < logs.length; i++) {
    const len = dayDifference(logs[i - 1].start, logs[i].start);
    rows.push({ start: logs[i - 1].start, len, bleed: dayDifference(logs[i - 1].start, logs[i - 1].end) + 1 });
  }
  const maxLen = Math.max(45, ...rows.map(r => r.len));
  rows.slice(-6).reverse().forEach(r => {
    const bleedPct = (Math.min(r.bleed, r.len) / maxLen) * 100;
    const restPct = ((r.len - Math.min(r.bleed, r.len)) / maxLen) * 100;
    box.append(el("div", { class: "cycle-bar-row" },
      el("span", { text: shortDate(r.start) }),
      el("div", { class: "cycle-bar", role: "img", "aria-label": `${r.len}-day cycle with ${r.bleed}-day period` },
        el("div", { class: "bleed", style: `width:${bleedPct}%` }), el("div", { class: "rest", style: `width:${restPct}%` })),
      el("strong", { text: `${r.len} d` })));
  });
}

function renderPeriodHistory() {
  const box = $("periodHistory");
  box.replaceChildren();
  if (!periodLogs.length) { box.append(el("p", { class: "muted", text: "No periods logged yet." })); return; }
  sortedPeriodLogs().reverse().slice(0, 12).forEach(log => {
    const days = dayDifference(log.start, log.end) + 1;
    box.append(el("div", { class: "history-item" },
      el("div", {}, el("strong", { text: displayDate(log.start) }),
        el("div", { class: "muted", text: log.end === log.start ? "1 day" : `To ${displayDate(log.end)}, ${plural(days, "day")}` })),
      el("button", {
        type: "button", class: "secondary", text: "Delete", "aria-label": `Delete period starting ${displayDate(log.start)}`,
        onclick: () => {
          if (!confirm("Delete this period record?")) return;
          periodLogs = periodLogs.filter(p => p.start !== log.start);
          save("periodLogs", periodLogs);
          renderCycle();
        }
      })));
  });
}

function renderCycle() {
  renderRing();
  renderStatus();
  renderWeekStrip();
  renderCalendar();
  renderInsights();
  renderCycleChart();
  renderPeriodHistory();
  if (typeof renderDashboard === "function") renderDashboard();
}

function markPeriodDay(date, on) {
  const set = loggedPeriodDates();
  if (on) set.add(date); else set.delete(date);
  periodLogs = rangesFromSet(set);
  save("periodLogs", periodLogs);
}

$("quickLogBtn").addEventListener("click", () => {
  if ($("quickLogBtn").dataset.mode === "edit") { $("editPeriodBtn").click(); return; }
  const t = todayStr(), continuing = loggedPeriodDates().has(addDays(t, -1));
  markPeriodDay(t, true);
  renderCycle();
  showToast(continuing ? "Today added to your period." : "Period start logged for today.");
});
$("logTodayBtn").addEventListener("click", () => openDaySheet(todayStr()));
$("editPeriodBtn").addEventListener("click", () => {
  editMode = true;
  editSet = loggedPeriodDates();
  $("editBar").hidden = false;
  renderCalendar();
  $("editBar").scrollIntoView({ block: "nearest" });
});
$("cancelEditBtn").addEventListener("click", () => { editMode = false; $("editBar").hidden = true; renderCalendar(); });
$("saveEditBtn").addEventListener("click", () => {
  periodLogs = rangesFromSet(editSet);
  save("periodLogs", periodLogs);
  editMode = false;
  $("editBar").hidden = true;
  renderCycle();
  showToast("Period dates saved.");
});
$("prevMonth").addEventListener("click", () => { calendarView = new Date(calendarView.getFullYear(), calendarView.getMonth() - 1, 1); renderCalendar(); });
$("nextMonth").addEventListener("click", () => { calendarView = new Date(calendarView.getFullYear(), calendarView.getMonth() + 1, 1); renderCalendar(); });

/* ---------------- day log sheet ---------------- */
let sheetReturnFocus = null;
function openSheet() {
  sheetReturnFocus = document.activeElement;
  $("sheetBackdrop").hidden = false;
  document.body.classList.add("no-scroll");
  $("sheetClose").focus();
}
function closeSheet() {
  if ($("sheetBackdrop").hidden) return;
  $("sheetBackdrop").hidden = true;
  document.body.classList.remove("no-scroll");
  if (sheetReturnFocus && sheetReturnFocus.focus) sheetReturnFocus.focus();
}
$("sheetClose").addEventListener("click", closeSheet);
$("sheetBackdrop").addEventListener("click", e => { if (e.target === $("sheetBackdrop")) closeSheet(); });

function chipGroup(title, options, draft, key, multi) {
  const wrap = el("div", { class: "chips", role: "group", "aria-label": title });
  const refresh = () => wrap.querySelectorAll(".chip").forEach(c => {
    const v = c.dataset.value;
    c.setAttribute("aria-pressed", String(multi ? draft[key].has(v) : draft[key] === v));
  });
  options.forEach(o => wrap.append(el("button", {
    type: "button", class: "chip", text: o, "data-value": o, "aria-pressed": "false",
    onclick: () => {
      if (multi) { if (draft[key].has(o)) draft[key].delete(o); else draft[key].add(o); }
      else draft[key] = draft[key] === o ? null : o;
      refresh();
    }
  })));
  refresh();
  return [el("h4", { text: title }), wrap];
}

function openDaySheet(date) {
  const t = todayStr();
  $("sheetTitle").textContent = date === t ? `Today, ${shortDate(date)}` : displayDate(date);
  const body = $("sheetBody");
  body.replaceChildren();
  const logged = loggedPeriodDates();
  const type = dayType(date, logged);
  const ctx = cycleContext(date);
  if (ctx && ctx.day <= ctx.L) {
    const chance = type === "fertile" || type === "ovulation" ? "Higher chance of pregnancy (estimate)" : type === "period" || type === "predicted" ? "Period" : "Lower chance of pregnancy (estimate)";
    body.append(el("p", { class: "muted", text: `Cycle day ${ctx.day}. ${chance}.` }));
  }
  if (date > t) { body.append(el("p", { text: "You can log this day once it arrives." })); openSheet(); return; }

  const entry = dayLogs[date] || {};
  const draft = {
    period: logged.has(date), flow: entry.flow || null,
    symptoms: new Set(entry.symptoms || []), mood: new Set(entry.mood || []),
    pain: entry.pain || null, discharge: entry.discharge || null,
    ovTest: entry.ovTest || null, pregTest: entry.pregTest || null
  };
  const periodChip = el("button", {
    type: "button", class: "chip", text: "🩸 Period on this day", "aria-pressed": String(draft.period),
    onclick: () => { draft.period = !draft.period; periodChip.setAttribute("aria-pressed", String(draft.period)); }
  });
  body.append(el("h4", { text: "Period" }), el("div", { class: "chips" }, periodChip));
  body.append(...chipGroup("Flow", FLOWS, draft, "flow", false));
  body.append(...chipGroup("Symptoms", SYMPTOMS, draft, "symptoms", true));
  body.append(...chipGroup("Pain", PAIN, draft, "pain", false));
  body.append(...chipGroup("Mood", MOODS, draft, "mood", true));
  body.append(...chipGroup("Vaginal discharge", DISCHARGE, draft, "discharge", false));
  body.append(...chipGroup("Ovulation test", OV_TEST, draft, "ovTest", false));
  body.append(...chipGroup("Pregnancy test", PREG_TEST, draft, "pregTest", false));

  const weight = el("input", { id: "dayWeight", type: "number", step: "0.1", min: "25", max: "200", inputmode: "decimal" });
  const temp = el("input", { id: "dayTemp", type: "number", step: "0.01", min: "34", max: "39", inputmode: "decimal" });
  weight.value = entry.weight || "";
  temp.value = entry.temp || "";
  body.append(el("div", { class: "number-row" },
    el("div", {}, el("label", { for: "dayWeight", text: "Weight (kg)" }), weight),
    el("div", {}, el("label", { for: "dayTemp", text: "Body temperature (°C)" }), temp)));
  const notes = el("textarea", { id: "dayNotes", maxlength: "500", placeholder: "Anything else you noticed?" });
  notes.value = entry.notes || "";
  body.append(el("label", { for: "dayNotes", text: "Notes" }), notes);

  const collect = () => {
    const e = {
      flow: draft.flow, symptoms: [...draft.symptoms], mood: [...draft.mood], pain: draft.pain,
      discharge: draft.discharge, ovTest: draft.ovTest, pregTest: draft.pregTest,
      weight: weight.value ? Number(weight.value) : null, temp: temp.value ? Number(temp.value) : null,
      notes: notes.value.trim()
    };
    Object.keys(e).forEach(k => { if (e[k] === null || e[k] === "" || (Array.isArray(e[k]) && !e[k].length)) delete e[k]; });
    return e;
  };

  body.append(el("div", { class: "row-btns" },
    el("button", {
      type: "button", text: "Save",
      onclick: () => {
        const e = collect();
        if (Object.keys(e).length) dayLogs[date] = e; else delete dayLogs[date];
        save("dayLogs", dayLogs);
        if (draft.period !== logged.has(date)) markPeriodDay(date, draft.period);
        closeSheet();
        renderCycle();
        renderSymptomHistory();
        showToast("Saved to your log.");
        if (draft.pregTest === "Positive" || draft.pregTest === "Faint line") {
          showToast("A positive test is worth confirming with a doctor, who can also guide your next steps.");
        }
      }
    }),
    el("button", {
      type: "button", class: "secondary", text: "Ask MiniDoc about this day",
      onclick: () => {
        const summary = describeEntry(collect());
        closeSheet();
        showPage("assistant");
        sendToMiniDoc(summary
          ? `On ${displayDate(date)} (cycle day ${ctx ? ctx.day : "unknown"}) I logged: ${summary}. What could this mean, and what can help?`
          : `What usually happens on cycle day ${ctx ? ctx.day : ""}, and what might I notice?`);
      }
    })));
  openSheet();
}

/* ---------------- onboarding (Flo-style first run) ---------------- */
function startOnboarding() {
  const data = { name: firstName(), last: "", unknownLast: false, period: 5, cycle: 28, unsureCycle: false, goals: new Set() };
  let step = 0;
  $("modalBackdrop").dataset.locked = "1";

  const stepper = (key, min, max) => {
    const out = el("output", { text: `${data[key]} days`, "aria-live": "polite" });
    const set = v => { data[key] = Math.max(min, Math.min(max, v)); out.textContent = `${data[key]} days`; };
    return el("div", { class: "stepper" },
      el("button", { type: "button", class: "secondary", text: "−", "aria-label": "Fewer days", onclick: () => set(data[key] - 1) }),
      out,
      el("button", { type: "button", class: "secondary", text: "+", "aria-label": "More days", onclick: () => set(data[key] + 1) }));
  };

  const steps = [
    box => {
      const input = el("input", { id: "obName", maxlength: "30", autocomplete: "given-name", placeholder: "Your first name" });
      input.value = data.name;
      box.append(el("h2", { id: "modalTitle", text: "Welcome to HerCare 💗" }),
        el("p", { text: "A few quick questions so predictions fit you. You can change these later." }),
        el("label", { for: "obName", text: "What should we call you?" }), input);
      return () => { data.name = input.value.trim(); return true; };
    },
    box => {
      const input = el("input", { id: "obLast", type: "date", max: todayStr() });
      input.value = data.last;
      const unknown = el("input", { type: "checkbox", id: "obUnknown" });
      unknown.checked = data.unknownLast;
      box.append(el("h2", { id: "modalTitle", text: "When did your last period start?" }),
        el("label", { for: "obLast", text: "First day of your last period" }), input,
        el("label", { class: "check" }, unknown, "I don't remember"));
      return () => {
        data.unknownLast = unknown.checked;
        data.last = unknown.checked ? "" : input.value;
        if (!data.last && !data.unknownLast) { showToast("Pick a date, or tick “I don't remember”."); return false; }
        return true;
      };
    },
    box => {
      box.append(el("h2", { id: "modalTitle", text: "How long does your period usually last?" }),
        el("p", { class: "muted", text: "Most periods last 2–7 days." }), stepper("period", 1, 12));
      return () => true;
    },
    box => {
      const unsure = el("input", { type: "checkbox", id: "obUnsure" });
      unsure.checked = data.unsureCycle;
      box.append(el("h2", { id: "modalTitle", text: "How long is your cycle usually?" }),
        el("p", { class: "muted", text: "From the first day of one period to the first day of the next. 21–35 days is typical." }),
        stepper("cycle", 15, 60), el("label", { class: "check" }, unsure, "Not sure, or my cycles are irregular"));
      return () => { data.unsureCycle = unsure.checked; return true; };
    },
    box => {
      const opts = ["Track my cycle", "Understand PCOS/PCOD symptoms", "Build healthy habits", "Remember my medicines", "Manage period pain"];
      const wrap = el("div", { class: "chips" });
      opts.forEach(o => wrap.append(el("button", {
        type: "button", class: "chip", text: o, "aria-pressed": String(data.goals.has(o)),
        onclick: ev => { if (data.goals.has(o)) data.goals.delete(o); else data.goals.add(o); ev.target.setAttribute("aria-pressed", String(data.goals.has(o))); }
      })));
      box.append(el("h2", { id: "modalTitle", text: "What would you like help with?" }), el("p", { class: "muted", text: "Pick any." }), wrap);
      return () => true;
    }
  ];

  const finish = () => {
    settings.name = data.name;
    settings.typicalPeriod = data.period;
    settings.typicalCycle = data.unsureCycle ? 28 : data.cycle;
    settings.irregularSelfReported = data.unsureCycle;
    settings.focusAreas = [...data.goals];
    settings.onboarded = true;
    save("settings", settings);
    if (data.last && !periodLogs.length) {
      const set = new Set();
      for (let i = 0; i < data.period; i++) { const d = addDays(data.last, i); if (d <= todayStr()) set.add(d); }
      periodLogs = rangesFromSet(set);
      save("periodLogs", periodLogs);
    }
    delete $("modalBackdrop").dataset.locked;
    closeModal();
    renderAll();
    resetChat();
    showToast(data.last ? "You're all set. Your predictions are ready 🌸" : "You're all set. Log your next period when it starts 🌸");
  };

  const render = () => openModal(box => {
    const commit = steps[step](box);
    const dots = el("div", { class: "dots", "aria-hidden": "true" }, steps.map((_, i) => el("span", { class: i === step ? "on" : "" })));
    box.append(el("div", { class: "row-btns" },
      step > 0 ? el("button", { type: "button", class: "secondary", text: "Back", onclick: () => { commit(); step--; render(); } }) : null,
      el("button", {
        type: "button", text: step === steps.length - 1 ? "Finish" : "Next",
        onclick: () => { if (!commit()) return; if (step === steps.length - 1) finish(); else { step++; render(); } }
      })), dots);
  });
  render();
}
