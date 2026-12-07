"use strict";
/* HerCare core: helpers, API, sign-in, storage, navigation. Loaded first. */

const CFG = window.HERCARE || {};
const API_BASE = (CFG.API_BASE || "").replace(/\/$/, "");
const $ = id => document.getElementById(id);
const ORIGINAL_TITLE = document.title;
const pad = n => String(n).padStart(2, "0");

/* ---------------- dates ---------------- */
function dateString(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function todayStr() { return dateString(new Date()); }
function utcValue(s) { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); }
function addDays(s, n) { return new Date(utcValue(s) + n * 86400000).toISOString().slice(0, 10); }
function dayDifference(a, b) { return Math.round((utcValue(b) - utcValue(a)) / 86400000); }
function localDate(s) { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); }
function displayDate(s) {
  return s ? localDate(s).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "Not entered";
}
function shortDate(s) { return localDate(s).toLocaleDateString(undefined, { day: "numeric", month: "short" }); }
function plural(n, word) { return `${n} ${word}${n === 1 ? "" : "s"}`; }
function avg(list) { return list.reduce((s, v) => s + v, 0) / list.length; }
function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

/* ---------------- DOM ---------------- */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k === "html") node.innerHTML = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? "" : v);
  }
  children.flat().forEach(c => { if (c !== null && c !== undefined && c !== false) node.append(c); });
  return node;
}

function showToast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => { t.hidden = true; }, 3800);
}
function setSync(msg) { $("syncStatus").textContent = msg ? " " + msg : ""; }

/* Safe mini-markdown for MiniDoc replies: escapes HTML, then bold, italics, lists. */
function renderMarkdown(md) {
  const esc = s => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const inline = s => esc(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[\s(])\*(?!\s)([^*]+?)\*(?=[\s).,!?]|$)/g, "$1<em>$2</em>");
  const out = [];
  let list = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  md.split(/\r?\n/).forEach(line => {
    const t = line.trim();
    let m;
    if (!t) { close(); return; }
    if ((m = t.match(/^[-*•]\s+(.*)/))) {
      if (list !== "ul") { close(); out.push("<ul>"); list = "ul"; }
      out.push(`<li>${inline(m[1])}</li>`);
      return;
    }
    if ((m = t.match(/^\d+[.)]\s+(.*)/))) {
      if (list !== "ol") { close(); out.push("<ol>"); list = "ol"; }
      out.push(`<li>${inline(m[1])}</li>`);
      return;
    }
    close();
    if ((m = t.match(/^#{1,6}\s+(.*)/))) { out.push(`<p><strong>${inline(m[1])}</strong></p>`); return; }
    out.push(`<p>${inline(t)}</p>`);
  });
  close();
  return out.join("");
}

/* ---------------- modal + sheet ---------------- */
let modalReturnFocus = null;
function openModal(build) {
  modalReturnFocus = document.activeElement;
  const box = $("modalBox");
  box.replaceChildren();
  build(box);
  $("modalBackdrop").hidden = false;
  document.body.classList.add("no-scroll");
  const first = box.querySelector("button, input, select");
  if (first) first.focus();
}
function closeModal() {
  if ($("modalBackdrop").hidden) return;
  $("modalBackdrop").hidden = true;
  document.body.classList.remove("no-scroll");
  if (modalReturnFocus && modalReturnFocus.focus) modalReturnFocus.focus();
}

/* ---------------- native bridge (Android app) ---------------- */
const Native = {
  get isApp() { return Boolean(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); },
  get plugin() { return this.isApp ? (window.Capacitor.Plugins || {}).HerCareNative || null : null; },
  get available() { return Boolean(this.plugin); },
  get firebase() { return this.isApp ? (window.Capacitor.Plugins || {}).FirebaseAuthentication || null : null; }
};

/* ---------------- sign-in ---------------- */
const firebaseConfigured = Boolean(CFG.FIREBASE && CFG.FIREBASE.apiKey);

const Auth = {
  mode: "dev",         // "web" | "native" | "dev"
  fb: null,
  recaptcha: null,
  confirmation: null,
  verificationId: null,

  async init(onUser) {
    if (Native.firebase && firebaseConfigured) this.mode = "native";
    else if (firebaseConfigured && typeof firebase !== "undefined") this.mode = "web";
    else this.mode = "dev";

    if (this.mode === "web") {
      firebase.initializeApp(CFG.FIREBASE);
      this.fb = firebase.auth();
      this.fb.useDeviceLanguage();
      this.fb.getRedirectResult().catch(authError);
      this.fb.onAuthStateChanged(u => onUser(u ? mapUser(u) : null));
    } else if (this.mode === "native") {
      const FA = Native.firebase;
      FA.addListener("authStateChange", ({ user }) => onUser(user ? mapUser(user) : null));
      const { user } = await FA.getCurrentUser();
      onUser(user ? mapUser(user) : null);
    } else {
      const id = localStorage.getItem("hercare_device_id");
      onUser(id && localStorage.getItem("hercare_dev_signed_in") ? devUser(id) : null);
    }
  },

  async google() {
    if (this.mode === "native") return Native.firebase.signInWithGoogle();
    const provider = new firebase.auth.GoogleAuthProvider();
    try { await this.fb.signInWithPopup(provider); }
    catch (e) { if (e.code === "auth/popup-blocked") return this.fb.signInWithRedirect(provider); throw e; }
  },

  async sendOtp(phone) {
    if (this.mode === "native") {
      const FA = Native.firebase;
      await FA.removeAllListeners();
      FA.addListener("authStateChange", ({ user }) => authListener(user ? mapUser(user) : null));
      return new Promise((resolve, reject) => {
        FA.addListener("phoneCodeSent", e => { this.verificationId = e.verificationId; resolve(); });
        FA.addListener("phoneVerificationFailed", e => reject({ code: "auth/phone-failed", message: e.message }));
        FA.addListener("phoneVerificationCompleted", () => resolve("auto"));
        FA.signInWithPhoneNumber({ phoneNumber: phone }).catch(reject);
      });
    }
    if (!this.recaptcha) this.recaptcha = new firebase.auth.RecaptchaVerifier("recaptcha", { size: "invisible" });
    try { this.confirmation = await this.fb.signInWithPhoneNumber(phone, this.recaptcha); }
    catch (e) { this.recaptcha.clear(); this.recaptcha = null; throw e; }
  },

  async verifyOtp(code) {
    if (this.mode === "native") {
      return Native.firebase.confirmVerificationCode({ verificationId: this.verificationId, verificationCode: code });
    }
    return this.confirmation.confirm(code);
  },

  async guest() {
    if (this.mode === "native") return Native.firebase.signInAnonymously();
    if (this.mode === "web") return this.fb.signInAnonymously();
    let id = localStorage.getItem("hercare_device_id");
    if (!id) { id = (crypto.randomUUID ? crypto.randomUUID() : newId() + newId()).replace(/[^A-Za-z0-9_-]/g, ""); localStorage.setItem("hercare_device_id", id); }
    localStorage.setItem("hercare_dev_signed_in", "1");
    authListener(devUser(id));
  },

  async signOut() {
    if (this.mode === "native") return Native.firebase.signOut();
    if (this.mode === "web") return this.fb.signOut();
    localStorage.removeItem("hercare_dev_signed_in");
    authListener(null);
  },

  async token() {
    if (!session) return null;
    if (this.mode === "native") return (await Native.firebase.getIdToken()).token;
    if (this.mode === "web") return this.fb.currentUser ? this.fb.currentUser.getIdToken() : null;
    return session.uid;
  }
};

function mapUser(u) {
  return {
    uid: u.uid,
    name: u.displayName || u.phoneNumber || u.email || "",
    anonymous: Boolean(u.isAnonymous)
  };
}
function devUser(id) { return { uid: "dev:" + id.slice(0, 64), name: "", anonymous: true }; }

/* ---------------- API ---------------- */
async function api(path, { method = "GET", body, form, raw = false, signal } = {}) {
  const headers = {};
  const token = await Auth.token().catch(() => null);
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
  const r = await fetch(API_BASE + path, { method, headers, body: payload, signal });
  if (raw) return r;
  let data = null;
  try { data = await r.json(); } catch (e) { data = null; }
  if (!r.ok) {
    const err = new Error((data && data.error) || `Request failed (${r.status})`);
    err.status = r.status;
    throw err;
  }
  return data;
}

/* ---------------- session + storage ---------------- */
let session = null;
let serverInfo = null;
const DATA_KEYS = ["periodLogs", "dayLogs", "goals", "goalProgress", "focusStats", "blocklist", "nutritionProfile", "labReport", "settings"];

let periodLogs = [], dayLogs = {}, goals = [], goalProgress = {}, focusStats = {};
let blocklist = [], nutritionProfile = null, labReport = null, settings = {};

function storeKey(key) { return `hercare_${session ? session.uid : "anon"}_${key}`; }

function load(key, fallback) {
  try { const v = localStorage.getItem(storeKey(key)); return v ? JSON.parse(v) : fallback; }
  catch (e) { return fallback; }
}

async function save(key, value) {
  if (!DATA_KEYS.includes(key)) { console.error("Unknown data key", key); return false; }
  try { localStorage.setItem(storeKey(key), JSON.stringify(value)); }
  catch (e) { showToast("Couldn't save on this device. Storage may be full."); return false; }
  try {
    await api(`/api/data/${encodeURIComponent(key)}`, { method: "POST", body: { data: value } });
    setSync("Synced");
    return true;
  } catch (e) {
    setSync("Saved here. Sync failed.");
    return false;
  }
}

async function restoreFromServer() {
  try {
    const { data } = await api("/api/data");
    Object.entries(data || {}).forEach(([k, v]) => { if (DATA_KEYS.includes(k)) localStorage.setItem(storeKey(k), JSON.stringify(v)); });
    setSync("Synced");
  } catch (e) {
    setSync(e.status === 401 ? "Sign-in problem" : "Offline. Using this device.");
  }
}

function loadState() {
  periodLogs = load("periodLogs", []).filter(l => l && l.start).map(l => ({ start: l.start, end: l.end || l.start }));
  dayLogs = load("dayLogs", {});
  goals = load("goals", null) || defaultGoals();
  goalProgress = load("goalProgress", {});
  focusStats = load("focusStats", {});
  blocklist = load("blocklist", []).map(b => (typeof b === "string" ? { label: b } : b));
  nutritionProfile = load("nutritionProfile", null);
  labReport = load("labReport", null);
  settings = load("settings", {});
}

function firstName() {
  const n = (settings && settings.name) || (session && session.name) || "";
  if (!n || n.startsWith("+") || n.includes("@")) return "";
  return n.split(" ")[0];
}

/* ---------------- sign-in screen ---------------- */
let authListener = () => {};

function authError(e) {
  const code = e && e.code ? e.code : "";
  if (["auth/popup-closed-by-user", "auth/cancelled-popup-request"].includes(code)) return;
  const messages = {
    "auth/invalid-phone-number": "That mobile number doesn't look right. Check it and try again.",
    "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
    "auth/invalid-verification-code": "That code is incorrect. Check the SMS and try again.",
    "auth/code-expired": "That code has expired. Request a new one.",
    "auth/operation-not-allowed": "This sign-in method isn't switched on in Firebase yet.",
    "auth/admin-restricted-operation": "Guest sign-in isn't switched on. Enable Anonymous in Firebase › Authentication.",
    "auth/unauthorized-domain": "This website isn't in your Firebase authorised domains list.",
    "auth/billing-not-enabled": "Phone sign-in needs billing on your Firebase project. Use Google or a Firebase test number for now.",
    "auth/network-request-failed": "No internet connection. Check your network and try again."
  };
  $("authError").textContent = messages[code] || `Sign-in failed. ${e && e.message ? e.message : ""}`.trim();
}

function showAuthScreen() {
  session = null;
  $("appShell").hidden = true;
  $("authScreen").hidden = false;
  $("authLoading").hidden = true;
  $("authMain").hidden = false;
  $("phoneStep").hidden = false;
  $("otpStep").hidden = true;
  $("firebaseLogin").hidden = Auth.mode === "dev";
  $("devNotice").hidden = Auth.mode !== "dev";
}

$("googleBtn").addEventListener("click", async () => {
  $("authError").textContent = "";
  try { await Auth.google(); } catch (e) { authError(e); }
});

$("sendOtpBtn").addEventListener("click", async () => {
  $("authError").textContent = "";
  const cc = $("countryCode").value;
  const digits = $("phoneInput").value.replace(/\D/g, "");
  const ok = cc === "+91" ? /^[6-9]\d{9}$/.test(digits) : digits.length >= 6 && digits.length <= 14;
  if (!ok) { $("authError").textContent = cc === "+91" ? "Enter a 10-digit Indian mobile number." : "Enter a valid mobile number."; return; }
  const btn = $("sendOtpBtn");
  btn.disabled = true;
  btn.textContent = "Sending…";
  try {
    const res = await Auth.sendOtp(cc + digits);
    if (res !== "auto") {
      $("otpPhone").textContent = cc + " " + digits;
      $("phoneStep").hidden = true;
      $("otpStep").hidden = false;
      $("otpInput").value = "";
      $("otpInput").focus();
    }
  } catch (e) { authError(e); }
  finally { btn.disabled = false; btn.textContent = "Send OTP"; }
});

$("verifyOtpBtn").addEventListener("click", async () => {
  const code = $("otpInput").value.replace(/\D/g, "");
  if (code.length !== 6) { $("authError").textContent = "Enter the 6-digit code from the SMS."; return; }
  $("verifyOtpBtn").disabled = true;
  try { await Auth.verifyOtp(code); } catch (e) { authError(e); }
  finally { $("verifyOtpBtn").disabled = false; }
});

$("changeNumberBtn").addEventListener("click", () => {
  $("otpStep").hidden = true;
  $("phoneStep").hidden = false;
  $("authError").textContent = "";
});

$("guestBtn").addEventListener("click", async () => {
  $("authError").textContent = "";
  try { await Auth.guest(); } catch (e) { authError(e); }
});

/* ---------------- navigation ---------------- */
const pages = {
  dashboard: "Today 🌷",
  period: "Your cycle 🌸",
  assistant: "MiniDoc 💬",
  goals: "Goals & focus 🎯",
  reminders: "Medicine & alarms ⏰",
  nutrition: "Nourish yourself 🥗",
  learn: "Health library 📚",
  privacy: "Your privacy matters 🔒"
};

function showPage(id) {
  if (!$(id)) return;
  document.querySelectorAll(".section").forEach(s => s.classList.remove("active"));
  $(id).classList.add("active");
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.page === id));
  $("pageTitle").textContent = pages[id] || "HerCare";
  window.scrollTo({ top: 0 });
  if (id === "assistant" && typeof onMiniDocOpen === "function") onMiniDocOpen();
  if (id === "reminders" && typeof refreshDeliveryStatus === "function") refreshDeliveryStatus();
  if (id === "goals" && typeof refreshBlockerStatus === "function") refreshBlockerStatus();
}

document.querySelectorAll(".nav-btn").forEach(b => b.addEventListener("click", () => showPage(b.dataset.page)));
document.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => showPage(b.dataset.go)));
$("modalBackdrop").addEventListener("click", e => { if (e.target === $("modalBackdrop") && !$("modalBackdrop").dataset.locked) closeModal(); });
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  if (!$("modalBackdrop").dataset.locked) closeModal();
  if (typeof closeSheet === "function") closeSheet();
});
