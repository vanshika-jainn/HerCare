"use strict";
/* MiniDoc: streaming AI chat, saved conversations, guided check-in, doctor report. */

let conversationId = null;
let miniDocBusy = false;
let aiStatus = null;      // { ai, reason }
let checkinActive = false;
let conversationsLoaded = false;

function chatScroll() { $("chatBox").scrollTop = $("chatBox").scrollHeight; }

function addMsg(text, who = "bot", extra = "") {
  const node = el("div", { class: `message ${who === "user" ? "user" : ""} ${extra}`.trim() });
  if (who === "user") node.textContent = text;
  else node.innerHTML = renderMarkdown(text);
  $("chatBox").append(node);
  chatScroll();
  return node;
}

function addChoices(options, { multi = false, onDone }) {
  const wrap = el("div", { class: "chips chat-chips" });
  const picked = new Set();
  let finished = false;
  const finish = values => {
    if (finished) return;
    finished = true;
    wrap.querySelectorAll("button").forEach(b => { b.disabled = true; });
    onDone(values);
  };
  options.forEach(o => {
    const b = el("button", { type: "button", class: "chip", text: o, "aria-pressed": "false" });
    b.addEventListener("click", () => {
      if (!multi) { b.setAttribute("aria-pressed", "true"); finish([o]); return; }
      if (o === "None") { finish([]); return; }
      if (picked.has(o)) picked.delete(o); else picked.add(o);
      b.setAttribute("aria-pressed", String(picked.has(o)));
    });
    wrap.append(b);
  });
  if (multi) wrap.append(el("button", { type: "button", class: "chip chip-done", text: "Done", onclick: () => finish([...picked]) }));
  $("chatBox").append(wrap);
  chatScroll();
}

async function checkAiStatus() {
  try {
    aiStatus = await api("/api/minidoc/status");
  } catch (e) {
    aiStatus = { ai: false, reason: "HerCare can't reach its backend. Make sure the Backend terminal is running (python app.py)." };
  }
  $("aiBanner").hidden = aiStatus.ai;
  $("aiBanner").className = "ai-banner off";
  $("aiBannerText").textContent = aiStatus.ai ? "" :
    `⚠️ MiniDoc's AI isn't connected: ${aiStatus.reason} Add your key to backend/.env, restart the backend, then tap Check again. Until then, MiniDoc gives short prepared answers and check-ins still work.`;
  return aiStatus;
}

$("aiRecheckBtn").addEventListener("click", async () => {
  const s = await checkAiStatus();
  showToast(s.ai ? "MiniDoc's AI is connected ✓" : "Still not connected. Check the backend terminal for the reason.");
});

function resetChat() {
  conversationId = null;
  checkinActive = false;
  $("chatBox").replaceChildren();
  const name = firstName();
  addMsg(`Hi${name ? " " + name : ""}! I'm **MiniDoc** 💗 Ask me anything about periods, PCOS/PCOD, thyroid, period pain, nutrition or habits, or tell me how you're feeling today. I can also run a quick daily check-in.`);
  $("shareToggle").checked = Boolean(settings.shareWithMiniDoc);
}

async function loadConversations() {
  const select = $("chatHistorySelect");
  try {
    const { conversations } = await api("/api/minidoc/conversations");
    select.replaceChildren(el("option", { value: "", text: conversations.length ? "Past chats" : "No past chats" }));
    conversations.forEach(c => select.append(el("option", {
      value: c.id,
      text: `${new Date(c.updated_at * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short" })}: ${c.title}`
    })));
    if (conversationId) select.value = conversationId;
    conversationsLoaded = true;
  } catch (e) { /* offline: keep current list */ }
}

async function openConversation(id) {
  if (!id) return;
  try {
    const data = await api(`/api/minidoc/conversations/${encodeURIComponent(id)}`);
    conversationId = data.id;
    $("chatBox").replaceChildren();
    data.messages.forEach(m => addMsg(m.content, m.role === "user" ? "user" : "bot"));
  } catch (e) { showToast(e.message); }
}

function onMiniDocOpen() {
  if (!aiStatus) checkAiStatus();
  if (!conversationsLoaded) loadConversations();
}

/* ---------------- context sent to the AI (only with consent) ---------------- */
function buildContext() {
  const t = todayStr(), st = cycleStatus();
  const recent = {};
  for (let i = 0; i < 60; i++) { const d = addDays(t, -i); if (dayLogs[d]) recent[d] = dayLogs[d]; }
  const ctx = { today: t, recentDailyLogs: recent };
  if (settings.focusAreas && settings.focusAreas.length) ctx.whatTheyWantHelpWith = settings.focusAreas;
  if (settings.irregularSelfReported) ctx.selfReportedIrregularCycles = true;
  if (periodLogs.length) {
    ctx.cycle = {
      status: `${st.big}. ${st.small}.`,
      phase: st.phase ? PHASE_NAMES[st.phase] : null,
      averageCycleLengthDays: getCycleLength(),
      averagePeriodLengthDays: getPeriodLength(),
      recentCycleLengths: cycleLengths().slice(-8),
      recentPeriods: sortedPeriodLogs().slice(-8)
    };
  }
  if (nutritionProfile) {
    const b = bmiInfo(nutritionProfile);
    ctx.nutrition = { ...nutritionProfile, bmi: b.bmi.toFixed(1), bmiCategoryAsianCutoffs: b.category };
  }
  const flags = labFlags();
  if (flags.length) {
    ctx.labResults = {
      reportDate: labReport.date || null,
      values: flags.map(f => ({ test: f.label, value: f.value, unit: f.unit, note: f.flag ? f.flag.text : "Within the usual range" })),
      otherTests: (labReport.other || []).slice(0, 20)
    };
  }
  if (typeof reminderList !== "undefined" && reminderList.length) {
    ctx.medicineReminders = reminderList.filter(r => r.kind === "medicine").map(r => r.title);
  }
  return ctx;
}

/* ---------------- sending ---------------- */
const preparedAnswers = [
  { keys: ["pcod", "pcos"], answer: "**PCOS** (polycystic ovary syndrome) is a hormonal condition that can cause irregular periods, acne, extra hair growth and difficulty ovulating. Doctors diagnose it when 2 of 3 features are present (irregular ovulation, high androgens, polycystic ovaries on ultrasound) after ruling out other causes. **PCOD** is a term mostly used in India for similar ovarian changes. See the Health library for details." },
  { keys: ["normal", "irregular", "late", "cycle"], answer: "Adult cycles usually last **21–35 days**. If yours are often outside that range, you've missed periods for 3 months, or they worry you, see a doctor." },
  { keys: ["pain", "cramp"], answer: "A heat pad, gentle movement and rest can ease mild cramps. **Severe pain**, or pain that stops your daily activities, deserves a doctor's check. Sudden severe pain needs urgent care (112)." },
  { keys: ["diet", "food", "eat", "nutrition"], answer: "There's no single PCOS diet. Aim for regular meals with protein, whole grains, vegetables and fruit. Check the Nutrition tab for estimates based on your details." },
  { keys: ["medicine", "tablet", "treatment"], answer: "Treatment depends on your symptoms and goals. Don't start, stop or change a medicine based on this app; ask your doctor or pharmacist." }
];
function offlineAnswer(text) {
  const lower = text.toLowerCase().trim();
  if (/^(hi+|hello+|hey+|hii+|namaste|good (morning|afternoon|evening))\b/.test(lower)) {
    return `Hello${firstName() ? " " + firstName() : ""}! 👋 My AI isn't connected right now, so I can only give short prepared answers. You can still do a **daily check-in**, log symptoms on your calendar, or ask about PCOS, cramps, cycles or diet.`;
  }
  const m = preparedAnswers.find(a => a.keys.some(k => lower.includes(k)));
  return m ? m.answer : "I can't answer that properly while my AI is offline. Please try again once the server is connected, or ask a healthcare professional.";
}

function setBusy(b) {
  miniDocBusy = b;
  $("chatSend").disabled = b;
  $("attachBtn").disabled = b;
  $("chatSend").textContent = b ? "…" : "Send";
  if (!b) $("chatInput").focus();
}

/* ---------- attachments ---------- */
let pendingFile = null;

function setAttachment(file) {
  pendingFile = file;
  const box = $("attachPreview");
  box.replaceChildren();
  box.hidden = !file;
  if (!file) return;
  const thumb = file.type.startsWith("image/") ? el("img", { src: URL.createObjectURL(file), alt: "" }) : el("span", { text: "📄", "aria-hidden": "true", style: "flex:none;font-size:24px" });
  box.append(thumb, el("span", { text: `${file.name} is attached. Add a question or just tap Send.` }),
    el("button", { type: "button", class: "icon-btn", text: "✕", "aria-label": "Remove attachment", onclick: () => setAttachment(null) }));
}

$("attachBtn").addEventListener("click", () => $("chatFile").click());
$("chatFile").addEventListener("change", e => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  if (file.size > 8 * 1024 * 1024) { showToast("That file is over 8 MB. Try a smaller photo."); return; }
  if (!(file.type.startsWith("image/") || file.type === "application/pdf")) { showToast("Use a photo (JPG, PNG) or a PDF."); return; }
  setAttachment(file);
  $("chatInput").focus();
});

/* ---------- send ---------- */
async function sendToMiniDoc(text, file = null) {
  text = (text || "").trim();
  if (!text && !file) return;
  if (miniDocBusy) { showToast("MiniDoc is still answering. Wait a moment, then send again."); return false; }
  if (!aiStatus) await checkAiStatus();

  const userBubble = addMsg(text || "Please look at this file.", "user");
  if (file) userBubble.append(el("div", { class: "file-tag", text: `📎 ${file.name}` }));

  if (!aiStatus.ai) {
    addMsg(file
      ? "I can't read files while my AI isn't connected. You can type your lab values on the **Nutrition** page instead."
      : offlineAnswer(text));
    return true;
  }

  setBusy(true);
  const bubble = addMsg("", "bot", "cursor");
  let reply = "", pending = false, log = null, gotError = false;
  const paint = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; bubble.innerHTML = renderMarkdown(reply); chatScroll(); });
  };
  const fail = msg => {
    gotError = true;
    bubble.classList.remove("cursor");
    bubble.classList.add("error");
    bubble.textContent = msg;
  };

  // Give up if nothing arrives for a while, so MiniDoc never gets stuck.
  const controller = new AbortController();
  let timer = setTimeout(() => controller.abort(), file ? 90000 : 60000);
  const keepAlive = () => { clearTimeout(timer); timer = setTimeout(() => controller.abort(), 45000); };

  try {
    const context = settings.shareWithMiniDoc ? buildContext() : null;
    let options;
    if (file) {
      const form = new FormData();
      form.append("message", text);
      if (conversationId) form.append("conversation_id", conversationId);
      if (context) form.append("context", JSON.stringify(context));
      form.append("file", file);
      options = { method: "POST", raw: true, form, signal: controller.signal };
    } else {
      options = { method: "POST", raw: true, signal: controller.signal, body: { message: text, conversation_id: conversationId, context } };
    }
    const r = await api("/api/minidoc/chat", options);
    if (!r.ok) {
      let msg = `MiniDoc couldn't answer (error ${r.status}).`;
      try { msg = (await r.json()).error || msg; } catch (e) { /* not JSON */ }
      fail(msg);
      return true;
    }
    const reader = r.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      keepAlive();
      buffer += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buffer.indexOf("\n\n")) >= 0) {
        const chunk = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);
        let event = "message", data = "";
        chunk.split("\n").forEach(line => {
          if (line.startsWith("event:")) event = line.slice(6).trim();
          else if (line.startsWith("data:")) data += line.slice(5).trim();
        });
        let payload = {};
        try { payload = JSON.parse(data || "{}"); } catch (e) { continue; }
        if (event === "meta") conversationId = payload.conversation_id;
        else if (event === "delta") { reply += payload.text; paint(); }
        else if (event === "log") log = payload;
        else if (event === "error") { if (reply) { reply += "\n\n⚠️ " + payload.message; paint(); } else fail(payload.message); }
      }
    }
    if (!gotError) {
      bubble.classList.remove("cursor");
      if (reply) bubble.innerHTML = renderMarkdown(reply);
      else fail("MiniDoc didn't send an answer. Check the Backend terminal for an error, then try again.");
    }
    if (log) offerLog(log);
    if (file && reply) {
      addChoices(["Save lab values to my Nutrition page", "No thanks"], {
        onDone: v => { if (v[0].startsWith("Save")) { showPage("nutrition"); extractReportFile(file); } }
      });
    }
    loadConversations();
  } catch (e) {
    if (e.name === "AbortError") fail("MiniDoc took too long to reply. Check the Backend terminal for errors, then try again.");
    else fail("I can't reach the HerCare backend. Make sure the Backend terminal is running, then try again.");
  } finally {
    clearTimeout(timer);
    setBusy(false);
  }
  return true;
}

function offerLog(log) {
  const clean = {
    symptoms: (log.symptoms || []).filter(s => SYMPTOMS.includes(s)),
    mood: (log.mood || []).filter(m => MOODS.includes(m)),
    flow: FLOWS.includes(log.flow) ? log.flow : null,
    pain: PAIN.includes(log.pain) ? log.pain : null
  };
  const parts = [...clean.symptoms, ...clean.mood, clean.flow && `${clean.flow} flow`, clean.pain && clean.pain !== "None" && `${clean.pain} pain`].filter(Boolean);
  if (!parts.length) return;
  addMsg(`Want me to add this to today's log? *${parts.join(", ")}*`);
  addChoices(["Add to today's log", "No thanks"], {
    onDone: v => {
      if (!v[0].startsWith("Add")) return;
      const t = todayStr(), e = dayLogs[t] || {};
      if (clean.symptoms.length) e.symptoms = [...new Set([...(e.symptoms || []), ...clean.symptoms])];
      if (clean.mood.length) e.mood = [...new Set([...(e.mood || []), ...clean.mood])];
      if (clean.flow) e.flow = clean.flow;
      if (clean.pain) e.pain = clean.pain;
      dayLogs[t] = e;
      save("dayLogs", dayLogs);
      if (clean.flow && clean.flow !== "Spotting" && !loggedPeriodDates().has(t)) markPeriodDay(t, true);
      addMsg("Added ✓ You can change it from your calendar.");
      renderCycle();
      renderSymptomHistory();
    }
  });
}

/* ---------------- guided check-in ---------------- */
function startCheckin() {
  if (checkinActive || miniDocBusy) return;
  checkinActive = true;
  const steps = [
    { key: "flow", q: "How's your flow today?", options: ["No bleeding", ...FLOWS] },
    { key: "symptoms", q: "Any of these today? Pick all that fit, then tap **Done**.", options: [...SYMPTOMS, "None"], multi: true },
    { key: "pain", q: "How much is pain affecting you?", options: PAIN },
    { key: "mood", q: "And how's your mood?", options: [...MOODS, "None"], multi: true }
  ];
  const answers = {};
  let i = 0;
  const next = () => {
    if (i >= steps.length) { finishCheckin(answers); return; }
    const s = steps[i++];
    addMsg(s.q);
    addChoices(s.options, {
      multi: Boolean(s.multi),
      onDone: values => {
        addMsg(values.length ? values.join(", ") : "None", "user");
        answers[s.key] = s.multi ? values : values[0];
        next();
      }
    });
  };
  addMsg("Let's do today's check-in 📝 It takes about 20 seconds.");
  next();
}

function finishCheckin(a) {
  checkinActive = false;
  const t = todayStr(), e = dayLogs[t] || {};
  if (a.flow && a.flow !== "No bleeding") e.flow = a.flow;
  e.symptoms = [...new Set([...(e.symptoms || []), ...(a.symptoms || [])])];
  e.mood = [...new Set([...(e.mood || []), ...(a.mood || [])])];
  if (a.pain) e.pain = a.pain;
  ["symptoms", "mood"].forEach(k => { if (!e[k].length) delete e[k]; });
  dayLogs[t] = e;
  save("dayLogs", dayLogs);
  if (["Light", "Medium", "Heavy"].includes(a.flow) && !loggedPeriodDates().has(t)) markPeriodDay(t, true);
  renderCycle();
  renderSymptomHistory();
  addMsg("Saved to today's log ✓");

  const summary = describeEntry(e);
  if (aiStatus && aiStatus.ai && summary) {
    addMsg("Would you like my thoughts on today?");
    addChoices(["Yes, give me tips", "No thanks"], {
      onDone: v => {
        if (v[0].startsWith("Yes")) {
          const ctx = cycleStatus();
          sendToMiniDoc(`Here's my check-in for today (${ctx.small || "cycle day unknown"}): ${summary}. What could help me today?`);
        }
      }
    });
  } else if (a.pain === "Severe" || a.flow === "Heavy") {
    addMsg("Severe pain or heavy bleeding is worth talking to a doctor about. Get urgent help (112) if you feel faint or dizzy, or you're soaking a pad every hour for a couple of hours.");
  }
}

$("chatForm").addEventListener("submit", async e => {
  e.preventDefault();
  const text = $("chatInput").value;
  const file = pendingFile;
  if (!text.trim() && !file) { $("chatInput").focus(); return; }
  if (miniDocBusy) { showToast("MiniDoc is still answering. Wait a moment, then send again."); return; }
  $("chatInput").value = "";
  setAttachment(null);
  await sendToMiniDoc(text, file);
});
$("chipUpload").addEventListener("click", () => $("chatFile").click());
$("chipSymptoms").addEventListener("click", () => openDaySheet(todayStr()));
$("heroSymptomsBtn").addEventListener("click", () => { showPage("period"); openDaySheet(todayStr()); });
$("heroUploadBtn").addEventListener("click", () => { showPage("assistant"); $("chatFile").click(); });
document.querySelectorAll("[data-ask]").forEach(b => b.addEventListener("click", () => sendToMiniDoc(b.dataset.ask)));
document.querySelector("[data-checkin]").addEventListener("click", startCheckin);
$("heroCheckinBtn").addEventListener("click", () => { showPage("assistant"); startCheckin(); });
$("newChatBtn").addEventListener("click", () => { resetChat(); $("chatHistorySelect").value = ""; });
$("chatHistorySelect").addEventListener("change", e => openConversation(e.target.value));
$("shareToggle").addEventListener("change", () => {
  settings.shareWithMiniDoc = $("shareToggle").checked;
  save("settings", settings);
});

/* ---------------- symptom history + doctor report ---------------- */
function describeEntry(e) {
  if (!e) return "";
  return [
    e.flow && `Flow: ${e.flow}`,
    e.symptoms && e.symptoms.length && `Symptoms: ${e.symptoms.join(", ")}`,
    e.pain && e.pain !== "None" && `Pain: ${e.pain}`,
    e.mood && e.mood.length && `Mood: ${e.mood.join(", ")}`,
    e.discharge && e.discharge !== "None" && `Discharge: ${e.discharge}`,
    e.ovTest && `Ovulation test: ${e.ovTest}`,
    e.pregTest && `Pregnancy test: ${e.pregTest}`,
    e.weight && `Weight: ${e.weight} kg`,
    e.temp && `Temperature: ${e.temp} °C`,
    e.notes && `Notes: ${e.notes}`
  ].filter(Boolean).join(". ");
}

function renderSymptomHistory() {
  const box = $("symptomHistory");
  box.replaceChildren();
  const dates = Object.keys(dayLogs).filter(hasLog).sort().reverse().slice(0, 20);
  if (!dates.length) { box.append(el("p", { class: "muted", text: "Nothing logged yet. Do a check-in with MiniDoc, or tap a day on your calendar." })); return; }
  dates.forEach(d => box.append(el("div", { class: "article" }, el("strong", { text: displayDate(d) }), el("p", { text: describeEntry(dayLogs[d]) }))));
}

function reportText() {
  const lens = cycleLengths();
  let text = "HERCARE PERSONAL CYCLE AND SYMPTOM SUMMARY\n";
  text += `Name: ${settings.name || "Not given"}\nGenerated: ${displayDate(todayStr())}\n\n`;
  text += `Average cycle length: ${lens.length ? `${getCycleLength()} days (from ${plural(lens.length, "cycle")})` : "Not enough data"}\n`;
  if (lens.length) text += `Cycle lengths logged: ${lens.join(", ")} days\n`;
  text += `Average period length: ${periodLogs.length ? getPeriodLength() + " days" : "Not logged"}\n\n`;
  text += "PERIODS LOGGED (most recent first)\n";
  if (!periodLogs.length) text += "None\n";
  sortedPeriodLogs().reverse().forEach(p => { text += `- ${displayDate(p.start)} to ${displayDate(p.end)} (${plural(dayDifference(p.start, p.end) + 1, "day")})\n`; });
  text += "\nDAILY LOGS (last 90 days)\n";
  const since = addDays(todayStr(), -90);
  const dates = Object.keys(dayLogs).filter(d => d >= since && hasLog(d)).sort();
  if (!dates.length) text += "None\n";
  dates.forEach(d => { text += `- ${displayDate(d)}: ${describeEntry(dayLogs[d])}\n`; });
  const flags = labFlags();
  if (flags.length) {
    text += `\nLAB VALUES ENTERED BY USER${labReport.date ? " (report dated " + displayDate(labReport.date) + ")" : ""}\n`;
    flags.forEach(f => { text += `- ${f.label}: ${f.value} ${f.unit}\n`; });
  }
  if (typeof reminderList !== "undefined" && reminderList.some(r => r.kind === "medicine")) {
    text += "\nMEDICINE REMINDERS\n";
    reminderList.filter(r => r.kind === "medicine").forEach(r => { text += `- ${r.title} at ${r.time}\n`; });
  }
  text += "\nThis is a self-recorded summary, not a diagnosis. Please discuss it with a healthcare professional.\n";
  return text;
}

$("printReportBtn").addEventListener("click", () => {
  const win = window.open("", "_blank");
  if (!win) { showToast("Allow pop-ups to print, or use Download as text."); return; }
  const pre = win.document.createElement("pre");
  pre.style.cssText = "white-space:pre-wrap;font-family:Arial,sans-serif;line-height:1.6;padding:20px";
  pre.textContent = reportText();
  win.document.body.append(pre);
  win.document.title = "HerCare report";
  win.print();
});
$("downloadReportBtn").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([reportText()], { type: "text/plain;charset=utf-8" }));
  const a = el("a", { href: url, download: "HerCare-Report.txt" });
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
});
