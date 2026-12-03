// Party Invite frontend: no framework, no build step.
// Routes: "/" (create an event), "/mes-evenements" (hosted + joined events), "/e/:id" (an event),
// "/confidentialite" (the privacy note) and "/admin" (the site owner's dashboard).

import { EN, TR } from "./i18n.js";

const app = document.getElementById("app");
const STORE_KEY = "party-invite:v1";

// ---------- language ----------
// French, English or Turkish. The FR / EN / TR switch (saved in this browser) wins; otherwise the
// first French, English or Turkish entry in the browser's languages decides, English when there is none.
// The French text stays in the code; t() swaps in the English or Turkish from i18n.js (keyed by the French).

const LANG_KEY = "party-invite:lang";

function savedLang() {
  try {
    const v = localStorage.getItem(LANG_KEY);
    return v === "fr" || v === "en" || v === "tr" ? v : null;
  } catch {
    return null;
  }
}

function browserLang() {
  const list = navigator.languages?.length ? navigator.languages : [navigator.language || ""];
  for (const l of list) {
    const code = String(l).toLowerCase();
    if (code.startsWith("fr")) return "fr";
    if (code.startsWith("en")) return "en";
    if (code === "tr" || code.startsWith("tr-")) return "tr";
  }
  return "en";
}

let LANG = savedLang() || browserLang();
document.documentElement.lang = LANG;

// French text missing from i18n.js (English mode / Turkish mode only), to spot forgotten strings from the console.
const missingEn = new Set();
globalThis.__missingEn = missingEn;
const missingTr = new Set();
globalThis.__missingTr = missingTr;

// t("Bonjour {name}", { name }) → the English or Turkish when the app is in that language, else the French.
function t(fr, vars) {
  let s = fr;
  if (LANG === "en") {
    if (Object.hasOwn(EN, fr)) s = EN[fr];
    else missingEn.add(fr);
  } else if (LANG === "tr") {
    if (Object.hasOwn(TR, fr)) s = TR[fr];
    else missingTr.add(fr);
  }
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (Object.hasOwn(vars, k) ? String(vars[k]) : m)) : s;
}

// Singular or plural ("{n}" is the count): French uses the plural from 2, English for anything but 1.
// Turkish keeps the noun singular after a number ("3 fotoğraf"), so it always takes the `one` text.
function tn(n, one, many, vars) {
  const plural = LANG === "tr" ? false : LANG === "en" ? n !== 1 : n > 1;
  return t(plural ? many : one, { n, ...vars });
}

const locale = () => (LANG === "en" ? "en-GB" : LANG === "tr" ? "tr-TR" : "fr-FR");

function setLang(lang) {
  if (lang === LANG) return;
  LANG = lang;
  document.documentElement.lang = lang;
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // Storage blocked: the choice lasts until the page is reloaded.
  }
  // Redraw the page in the new language. The event page redraws from what it has (keeping
  // the scroll position and the comment being typed); other pages go through the router.
  document.querySelectorAll("dialog").forEach((d) => d.close());
  if (space && document.body.contains(space.list)) {
    const y = window.scrollY;
    renderSpace(space.eventId, space.data);
    window.scrollTo(0, y);
  } else route();
}

// The small FR / EN / TR switch shown in the top bar of every page.
function langSwitch() {
  const btn = (lang, label, name) =>
    `<button type="button" data-lang="${lang}" lang="${lang}" aria-pressed="${LANG === lang}" aria-label="${name}" title="${name}">${label}</button>`;
  return `<span class="lang-switch" role="group" aria-label="${esc(t("Langue"))}">${btn("fr", "FR", "Français")}${btn("en", "EN", "English")}${btn("tr", "TR", "Türkçe")}</span>`;
}

document.addEventListener("click", (ev) => {
  const btn = ev.target.closest("[data-lang]");
  if (btn) setLang(btn.dataset.lang);
});

// ---------- local identity ----------
// Per event we keep { guestId, token, name, title, date, time, isHost }. The token is what
// lets a returning guest skip the name step; the rest powers "Your events".

function loadStore() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY)) || { events: {}, lastName: "" };
  } catch {
    return { events: {}, lastName: "" };
  }
}

function saveStore(store) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // Private mode or storage blocked: the app still works for this visit.
  }
}

function getIdentity(eventId) {
  return loadStore().events[eventId] || null;
}

function setIdentity(eventId, data) {
  const store = loadStore();
  store.events[eventId] = { ...store.events[eventId], ...data };
  if (data.name) store.lastName = data.name;
  saveStore(store);
}

function forgetIdentity(eventId) {
  const store = loadStore();
  delete store.events[eventId];
  saveStore(store);
}

// ---------- move to partyinvite.app ----------
// Links shared before the domain existed point at party-invite.<sub>.workers.dev. Opening
// one sends the browser to the same page on partyinvite.app. The browser's storage belongs
// to one address, so the identities ("you're already in") and "Your events" go along in the
// URL fragment, which never reaches a server, and the new address adds them to its own.

const HOME_ORIGIN = "https://partyinvite.app";
const IMPORT_PREFIX = "#import=";

function toBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text) {
  const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

// Only the production workers.dev address moves; preview builds
// (<version>-party-invite.<sub>.workers.dev) and local dev stay where they are.
function isOldAddress(hostname) {
  return /^party-invite\.[^.]+\.workers\.dev$/.test(hostname);
}

// Returns true when the page is on its way to the new address (render nothing here).
function moveToNewAddress() {
  if (!isOldAddress(location.hostname)) return false;
  const store = loadStore();
  const hasData = Object.keys(store.events).length > 0 || store.lastName;
  const fragment = hasData ? IMPORT_PREFIX + toBase64Url(JSON.stringify(store)) : location.hash;
  location.replace(HOME_ORIGIN + location.pathname + location.search + fragment);
  return true;
}

// On the new address: add what the old address sent. An event this browser already knows
// keeps its own entry, so an import never replaces an identity that's already here.
function importFromOldAddress() {
  if (!location.hash.startsWith(IMPORT_PREFIX)) return;
  try {
    const incoming = JSON.parse(fromBase64Url(location.hash.slice(IMPORT_PREFIX.length)));
    const store = loadStore();
    for (const [eventId, entry] of Object.entries(incoming?.events || {})) {
      const valid = entry && typeof entry.token === "string" && typeof entry.guestId === "string";
      if (valid && !store.events[eventId]) store.events[eventId] = entry;
    }
    if (!store.lastName && typeof incoming?.lastName === "string") store.lastName = incoming.lastName;
    saveStore(store);
  } catch {
    // A damaged fragment: the guest just types their name again.
  }
  history.replaceState(history.state, "", location.pathname + location.search);
}

const MOVING = moveToNewAddress();
if (!MOVING) importFromOldAddress();

// ---------- personal link ----------
// /e/<event>#k=<guest token>: opens the event as that guest on another phone or browser.
// It is built here from the token this browser holds; the fragment never reaches a server.

const PERSONAL_PREFIX = "#k=";

function personalUrl(eventId, token) {
  return `${shareUrl(eventId)}${PERSONAL_PREFIX}${token}`;
}

// Takes the token out of the address bar right away, so it doesn't stay in the history or get
// copied along with the page's address. Returns it only when it looks like a token (base64url).
function takePersonalToken() {
  if (!location.hash.startsWith(PERSONAL_PREFIX)) return null;
  const token = location.hash.slice(PERSONAL_PREFIX.length);
  history.replaceState(history.state, "", location.pathname + location.search);
  return /^[A-Za-z0-9_-]{16,128}$/.test(token) ? token : null;
}

// ---------- api ----------

async function api(path, { method = "GET", body, token } = {}) {
  const headers = { "X-Lang": LANG };
  if (body) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  const wrote = trackWrite(method, path);
  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    wrote?.(null);
    throw new Error(t("Impossible de joindre le serveur. Vérifiez votre connexion, ou désactivez votre bloqueur de pubs pour ce site."));
  }
  const data = await res.json().catch(() => ({}));
  wrote?.(res, data);
  if (!res.ok) {
    const err = new Error(data.error || t("Erreur ({status})", { status: res.status }));
    err.status = res.status;
    throw err;
  }
  return data;
}

// ---------- tiny view helpers ----------

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);

function toast(message, ms = 2500) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (el.hidden = true), ms);
}

function formatWhen(date, time) {
  if (!date) return "";
  const [y, m, d] = date.split("-").map(Number);
  const day = new Date(y, m - 1, d).toLocaleDateString(locale(), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: new Date().getFullYear() === y ? undefined : "numeric",
  });
  if (!time) return day;
  const [hh, mm] = time.split(":").map(Number);
  const hour = new Date(2000, 0, 1, hh, mm).toLocaleTimeString(locale(), { hour: "numeric", minute: "2-digit" });
  return `${day} · ${hour}`;
}

// "J-12", "Demain !", "C'est aujourd'hui", or how long ago.
function countdown(date) {
  if (!date) return "";
  const [y, m, d] = date.split("-").map(Number);
  const today = new Date();
  const days = Math.round((new Date(y, m - 1, d) - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
  if (days === 0) return t("C'est aujourd'hui");
  if (days === 1) return t("Demain !");
  if (days > 1) return t("J-{n}", { n: days });
  if (days === -1) return t("C'était hier");
  return t("C'était il y a {n} jours", { n: -days });
}

// Colored initials bubble, same color for the same name everywhere.
// ---------- icons ----------
// The interface uses these inline SVG icons (Lucide-style strokes), never emojis.
// Emojis only appear in what people write: comments, reactions, the emoji picker.
const ICONS = {
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  route: '<path d="M3 11 22 2l-9 19-2-8-8-2z"/>',
  pencil: '<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
  sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  crown: '<path d="m2 6 4 11h12l4-11-6 5-4-7-4 7-6-5Z"/><path d="M6 21h12"/>',
  message: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  palette: '<path d="M12 2a10 10 0 0 0 0 20c.9 0 1.7-.8 1.7-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.8-1.7 1.7-1.7h2c3 0 5.5-2.5 5.5-5.5C22 6 17.5 2 12 2z"/><circle cx="7.5" cy="10.5" r="1"/><circle cx="10.5" cy="6.5" r="1"/><circle cx="15.5" cy="7.5" r="1"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  userPlus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  reply: '<path d="M9 17 4 12l5-5"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/>',
  pinned: '<path d="M12 17v5M9 10.8a2 2 0 0 1-1.1 1.8l-1.8.9A2 2 0 0 0 5 15.2v.8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.8a2 2 0 0 0-1.1-1.8l-1.8-.9a2 2 0 0 1-1.1-1.8V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  copy: '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  list: '<path d="m3 17 2 2 4-4M3 7l2 2 4-4M13 6h8M13 12h8M13 18h8"/>',
  party: '<path d="M5.8 11.3 2 22l10.7-3.8"/><path d="M11 13c1.9 1.9 2.8 4.2 2 5-.8.8-3.1-.1-5-2s-2.8-4.2-2-5c.8-.8 3.1.1 5 2Z"/><path d="M4 3h.01M22 8h.01M15 2h.01M22 20h.01M22 2l-2.2.8a2.9 2.9 0 0 0-2 3.1c.1.9-.6 1.6-1.4 1.6H16c-.9 0-1.6.6-1.8 1.4L14 10M22 13l-.8-.3c-.9-.3-1.8.2-2 1.1-.1.7-.7 1.2-1.4 1.2H17M11 2l.3.8c.3.9-.2 1.8-1.1 2-.7.1-1.2.7-1.2 1.4V7"/>',
};
function icon(name, cls = "") {
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name] || ""}</svg>`;
}

function avatar(name, size = "") {
  const clean = String(name || "?").trim();
  const initials = clean
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return `<span class="avatar ${size}" style="--hue:${hueOf(clean)}" aria-hidden="true">${esc(initials || "?")}</span>`;
}

// A stable color per name, shared by the avatar and the name above chat bubbles.
function hueOf(name) {
  let hash = 0;
  for (const ch of String(name || "?").trim()) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  return hash % 360;
}

// Overlapping faces of the people coming, "+N" when there are many.
function faces(people, max = 5) {
  if (!people.length) return "";
  const shown = people.slice(0, max).map((g) => avatar(g.name, "sm")).join("");
  const more = people.length > max ? `<span class="avatar sm more">+${people.length - max}</span>` : "";
  return `<span class="faces">${shown}${more}</span>`;
}

// A little burst of confetti from an element (used when someone says "Je viens").
function confetti(from) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const rect = from.getBoundingClientRect();
  const colors = ["#ffcd00", "#ff4d8d", "#3fcf8e", "#5b9dff", "#ff9f43", "#a78bfa"];
  for (let i = 0; i < 36; i++) {
    const bit = document.createElement("span");
    bit.className = "confetti";
    bit.style.left = `${rect.left + rect.width / 2}px`;
    bit.style.top = `${rect.top + rect.height / 2}px`;
    bit.style.background = colors[i % colors.length];
    bit.style.setProperty("--dx", `${(Math.random() - 0.5) * 320}px`);
    bit.style.setProperty("--dy", `${-120 - Math.random() * 220}px`);
    bit.style.setProperty("--rot", `${Math.random() * 720 - 360}deg`);
    document.body.appendChild(bit);
    setTimeout(() => bit.remove(), 1400);
  }
}

// Big header for an event: photo (or color gradient), countdown, title, date, theme.
function eventHero(eventId, ev, extra = "") {
  const photo = ev.background_version ? backgroundUrl(eventId, ev.background_version) : "";
  return `<header data-card="hero" class="event-hero ${photo ? "has-photo" : ""}" ${photo ? `style="--hero-image:url('${esc(photo)}')"` : ""}>
      <div class="hero-inner">
        ${ev.date ? `<span class="chip">${esc(countdown(ev.date))}</span>` : ""}
        ${extra}
        <h1>${esc(ev.title)}</h1>
        <p class="hero-when">${icon("calendar")} ${esc(formatWhen(ev.date, ev.time))}</p>
        ${ev.theme ? `<p class="hero-theme">${icon("sparkles")} ${esc(ev.theme)}</p>` : ""}
      </div>
    </header>`;
}

// ---------- add to calendar ----------
// Dates and times are Paris wall-clock values (see src/ics.ts, which builds the .ics file the
// same way): an event with a time lasts 4 hours, one without is an all-day event.
const CALENDAR_HOURS = 4;

// "20300601T200000/20300602T000000", or "20300601/20300602" for a whole day; null for a broken date.
function calendarDates(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "") || (time && !/^\d{2}:\d{2}$/.test(time))) return null;
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time ? time.split(":").map(Number) : [0, 0];
  const stamp = (addDays, addHours) => {
    const at = new Date(Date.UTC(y, m - 1, d + addDays, hh + addHours, mm)).toISOString(); // wall clock, moved as if UTC
    return time ? at.slice(0, 16).replace(/[-:]/g, "") + "00" : at.slice(0, 10).replace(/-/g, "");
  };
  return time ? `${stamp(0, 0)}/${stamp(0, CALENDAR_HOURS)}` : `${stamp(0, 0)}/${stamp(1, 0)}`;
}

// Google Calendar's "new event" page, filled in. The link in the details is the event's
// public link, never the personal one.
function googleCalendarUrl(eventId, ev) {
  const dates = calendarDates(ev.date, ev.time);
  if (!dates) return null;
  const q = new URLSearchParams({ action: "TEMPLATE", text: ev.title, dates, ctz: "Europe/Paris" });
  if (ev.address) q.set("location", ev.address);
  q.set("details", [ev.description, shareUrl(eventId)].filter(Boolean).join("\n\n"));
  return `https://calendar.google.com/calendar/render?${q}`;
}

// The party is over at noon (Paris time) the day after its date: same rule as joinClosed in src/index.ts.
function partyOver(date, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return true;
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}` >= `${next.toISOString().slice(0, 10)} 12:00`;
}

function mapsUrl(address) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

// Spotify links look like https://open.spotify.com/(intl-fr/)playlist/<id>?si=…
// Returns the embeddable player URL, or null for other links (short links, other services).
function spotifyEmbed(url) {
  try {
    const u = new URL(url);
    if (u.hostname !== "open.spotify.com") return null;
    const m = u.pathname.match(/^\/(?:intl-[a-z-]+\/)?(playlist|album|track|artist|show|episode)\/([A-Za-z0-9]+)/);
    return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}` : null;
  } catch {
    return null;
  }
}

function musicLabel(url) {
  return /spotify\.(com|link)/.test(url) ? t("Ouvrir dans Spotify") : t("Ouvrir la playlist");
}

// D1 stores UTC as "YYYY-MM-DD HH:MM:SS".
function formatAgo(sqlDate) {
  const then = new Date(sqlDate.replace(" ", "T") + "Z");
  const mins = Math.round((Date.now() - then) / 60000);
  if (mins < 1) return t("à l'instant");
  if (mins < 60) return t("il y a {n} min", { n: mins });
  const sameDay = then.toDateString() === new Date().toDateString();
  return sameDay
    ? then.toLocaleTimeString(locale(), { hour: "numeric", minute: "2-digit" })
    : then.toLocaleDateString(locale(), { day: "numeric", month: "short" }) +
        " · " +
        then.toLocaleTimeString(locale(), { hour: "numeric", minute: "2-digit" });
}

function shareUrl(eventId) {
  return `${location.origin}/e/${eventId}`;
}

function navigate(path) {
  history.pushState({ inApp: true }, "", path); // inApp: there is a page of this app to go back to
  route();
}

async function withBusy(button, fn) {
  button.disabled = true;
  try {
    await fn();
  } catch (err) {
    toast(err.message);
  } finally {
    button.disabled = false;
  }
}

// Fields shared by the create and edit forms.
function extraFields(event = {}) {
  return `
      <label>${t("Thème / dress code")} <span class="muted">${t("(facultatif)")}</span>
        <input name="theme" maxlength="200" placeholder="${esc(t("Années 80, tout en blanc…"))}" value="${esc(event.theme)}">
      </label>
      <fieldset class="stack">
        <legend>${icon("music")} ${t("Playlist")} <span class="muted">${t("(facultatif)")}</span></legend>
        <label>${t("Lien de la playlist Spotify")}
          <input name="playlist_url" type="url" maxlength="500" inputmode="url" placeholder="https://open.spotify.com/playlist/…" value="${esc(event.playlist_url)}">
        </label>
        <p class="muted small hint">${t("Astuce : dans Spotify, ouvrez la playlist → ⋯ → <em>Inviter des collaborateurs</em> et collez ce lien, pour que les invités puissent ajouter des chansons.")}</p>
        <label>${t("Message pour les invités")}
          <input name="playlist_note" maxlength="300" placeholder="${esc(t("Ajoutez vos chansons préférées"))}" value="${esc(event.playlist_note)}">
        </label>
      </fieldset>`;
}

// ---------- colors ----------
// Must match COLORS in src/index.ts. "" is the default violet (follows light/dark mode).
// Each theme sets buttons/links (accent), the page background (bg) and the cards (card).
const COLORS = {
  "": { name: "Nuit blanche", accent: "#c6f432", bg: "#111014", card: "#1e1c24" },
  violet: { name: "Violet", accent: "#7c3aed", bg: "#faf7ff", card: "#ffffff" },
  metro: { name: "Minuit", accent: "#ffcd00", bg: "#0f1d38", card: "#1a2b4f" },
  bleu: { name: "Bleu vif", accent: "#0055c8", bg: "#e6efff", card: "#ffffff" },
  vert: { name: "Vert", accent: "#00814f", bg: "#e3f5ec", card: "#ffffff" },
  rose: { name: "Rose", accent: "#d6337a", bg: "#ffe6f1", card: "#ffffff" },
  rouge: { name: "Rouge", accent: "#d12b2b", bg: "#ffece8", card: "#ffffff" },
  orange: { name: "Orange", accent: "#e2690b", bg: "#fff0e0", card: "#ffffff" },
  nuit: { name: "Nuit", accent: "#a78bfa", bg: "#0f0a1e", card: "#1d1433" },
  disco: { name: "Disco", accent: "#ff4fd8", bg: "#1a0b2e", card: "#2a1450" },
  foret: { name: "Forêt", accent: "#e9c46a", bg: "#10241c", card: "#1b3a2d" },
};
const HEX = /^#[0-9a-f]{6}$/i;

// ---------- card fonts and text colors ----------
// Must match FONTS and CARDS in src/index.ts. `g` is the Google Fonts family spec, loaded only when used.
const FONTS = {
  bricolage: { name: "Bricolage (moderne)", css: '"Bricolage Grotesque", system-ui, sans-serif', g: "Bricolage+Grotesque:opsz,wght@12..96,400;12..96,600;12..96,800" },
  system: { name: "Classique", css: 'system-ui, -apple-system, "Segoe UI", sans-serif' },
  playfair: { name: "Playfair (élégant)", css: '"Playfair Display", Georgia, serif', g: "Playfair+Display:wght@400;700" },
  abril: { name: "Abril (magazine)", css: '"Abril Fatface", Georgia, serif', g: "Abril+Fatface" },
  limelight: { name: "Limelight (art déco)", css: '"Limelight", Georgia, serif', g: "Limelight" },
  bebas: { name: "Bebas (affiche)", css: '"Bebas Neue", Impact, sans-serif', g: "Bebas+Neue" },
  poppins: { name: "Poppins (rond)", css: '"Poppins", system-ui, sans-serif', g: "Poppins:wght@400;600;800" },
  spacemono: { name: "Space Mono (machine à écrire)", css: '"Space Mono", ui-monospace, monospace', g: "Space+Mono:wght@400;700" },
  pacifico: { name: "Pacifico (rétro)", css: '"Pacifico", cursive', g: "Pacifico" },
  lobster: { name: "Lobster (bistrot)", css: '"Lobster", cursive', g: "Lobster" },
  dancing: { name: "Dancing Script (manuscrit)", css: '"Dancing Script", cursive', g: "Dancing+Script:wght@400;700" },
  caveat: { name: "Caveat (feutre)", css: '"Caveat", cursive', g: "Caveat:wght@400;700" },
};
// The event page cards a host can style, with the name shown in the picker.
const CARDS = [
  ["hero", "En-tête (titre, date)"],
  ["info", "Adresse et description"],
  ["rsvp", "Vous venez ?"],
  ["guests", "Invités"],
  ["items", "Qui apporte quoi ?"],
  ["music", "Playlist"],
  ["photos", "Photos"],
  ["comments", "Commentaires"],
];
const CARD_PROPS = { titleFont: "font", title: "color", textFont: "font", text: "color" };
// Cards the host can resize (half / full width) and move. The hero always stays on top.
const LAYOUT_CARDS = CARDS.map(([k]) => k).filter((k) => k !== "hero");

// The layout cards in display order: saved positions first, else the default order.
function cardOrder(cards) {
  const pos = (k) => cards[k]?.order ?? LAYOUT_CARDS.indexOf(k);
  return [...LAYOUT_CARDS].sort((a, b) => pos(a) - pos(b) || LAYOUT_CARDS.indexOf(a) - LAYOUT_CARDS.indexOf(b));
}

// Keeps only known cards and valid values: {info: {titleFont, title, textFont, text}, …}.
function cleanCards(cards) {
  const out = {};
  if (!cards || typeof cards !== "object") return out;
  for (const [key] of CARDS) {
    const style = cards[key];
    if (!style || typeof style !== "object") continue;
    const clean = {};
    for (const [prop, kind] of Object.entries(CARD_PROPS)) {
      const v = style[prop];
      if (kind === "font" ? Object.hasOwn(FONTS, v) : HEX.test(v || "")) clean[prop] = kind === "font" ? v : v.toLowerCase();
    }
    if (key !== "hero" && style.size === "half") clean.size = "half";
    if (key !== "hero" && Number.isInteger(style.order) && style.order >= 0 && style.order <= 20) clean.order = style.order;
    if (Object.keys(clean).length) out[key] = clean;
  }
  return out;
}

// The saved value is a theme name, or JSON: {theme} or custom colors {accent, bg, card}, plus optional cards.
// Returns {theme, custom, cards}: custom is null when a theme is used.
function parseStyle(value) {
  const out = { theme: "", custom: null, cards: {} };
  if (!value) return out;
  if (Object.hasOwn(COLORS, value)) return { ...out, theme: value };
  try {
    const v = JSON.parse(value);
    if (Object.hasOwn(COLORS, v.theme)) out.theme = v.theme;
    else if (["accent", "bg", "card"].every((k) => HEX.test(v[k]))) out.custom = { accent: v.accent, bg: v.bg, card: v.card };
    out.cards = cleanCards(v.cards);
  } catch {}
  return out;
}

// Back to the stored form: a plain theme name when there is nothing else, like before cards existed.
function serializeStyle(style) {
  const cards = cleanCards(style.cards);
  const extra = Object.keys(cards).length ? { cards } : {};
  if (style.custom) return JSON.stringify({ ...style.custom, ...extra });
  return extra.cards ? JSON.stringify({ theme: style.theme, ...extra }) : style.theme;
}

// The page colors {accent, bg, card} for a saved value, or null for the default (follows light/dark mode).
function parseColor(value) {
  const style = parseStyle(value);
  return style.custom || (style.theme ? COLORS[style.theme] : null);
}

const loadedFonts = new Set();
function loadFonts(keys) {
  const todo = [...new Set(keys)].filter((k) => FONTS[k]?.g && !loadedFonts.has(k));
  if (!todo.length) return;
  for (const k of todo) loadedFonts.add(k);
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?${todo.map((k) => `family=${FONTS[k].g}`).join("&")}&display=swap`;
  document.head.append(link);
}

// Per-card fonts and text colors, as a <style> tag. Values are whitelisted by cleanCards.
function applyCardStyles(cards) {
  let tag = document.getElementById("card-styles");
  if (!tag) {
    tag = document.createElement("style");
    tag.id = "card-styles";
    document.head.append(tag);
  }
  loadFonts(Object.values(cards).flatMap((c) => [c.titleFont, c.textFont]));
  const layout = cardOrder(cards)
    .map((key, i) => `#app > [data-card="${key}"] { order: ${i + 1};${cards[key]?.size === "half" ? " grid-column: auto;" : ""} }\n`)
    .join("");
  requestAnimationFrame(() => pairHalves(cards));
  tag.textContent = layout + Object.entries(cards)
    .map(([key, c]) => {
      const sel = `[data-card="${key}"]`;
      const text = [
        c.textFont && `font-family: ${FONTS[c.textFont].css}`,
        c.text && `color: ${c.text}; --text: ${c.text}; --muted: color-mix(in srgb, ${c.text} 68%, transparent)`,
      ].filter(Boolean);
      const title = [c.titleFont && `font-family: ${FONTS[c.titleFont].css}`, c.title && `color: ${c.title}`].filter(Boolean);
      return (text.length ? `${sel} { ${text.join("; ")}; }\n` : "") + (title.length ? `${sel} :is(h1, h2) { ${title.join("; ")}; }\n` : "");
    })
    .join("");
}

// Half-width cards sit side by side in pairs, in display order. A half card with no half
// neighbour to pair with (say the next card is hidden for guests) spans the full width instead.
// The card being edited in the "Aa" sheet keeps its half width even alone, so the host sees the change.
let editingCard = null;
function soloHalves(cards) {
  const shown = cardOrder(cards).filter((k) => app.querySelector(`:scope > [data-card="${k}"]`));
  const solo = new Set();
  let open = null;
  for (const k of shown) {
    if (cards[k]?.size !== "half") {
      if (open) solo.add(open);
      open = null;
    } else open = open ? null : k;
  }
  if (open) solo.add(open);
  return solo;
}
function pairHalves(cards) {
  const solo = soloHalves(cards);
  for (const el of app.querySelectorAll(":scope > [data-card]")) {
    el.classList.toggle("solo", solo.has(el.dataset.card) && el.dataset.card !== editingCard);
  }
}

function isDark(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.5;
}

const COLOR_PROPS = ["--accent", "--accent-text", "--accent-soft", "--bg", "--card", "--text", "--muted", "--border", "--fill", "--page-text", "color-scheme"];

// Applies the event's colors to the whole page; text colors are picked for contrast.
function applyColor(value) {
  const style = document.body.style;
  for (const prop of COLOR_PROPS) style.removeProperty(prop);
  applyCardStyles(parseStyle(value).cards);
  const c = parseColor(value);
  document.body.classList.toggle("light-ui", !!c && !isDark(c.card));
  if (!c) return syncPageEdge();
  const text = isDark(c.card) ? "#f3efff" : "#1b1033";
  style.setProperty("--accent", c.accent);
  style.setProperty("--accent-text", isDark(c.accent) ? "#ffffff" : "#1b1033");
  style.setProperty("--accent-soft", `color-mix(in srgb, ${c.accent} 14%, ${c.card})`);
  style.setProperty("--bg", c.bg);
  style.setProperty("--card", c.card);
  style.setProperty("--text", text);
  style.setProperty("--muted", `color-mix(in srgb, ${text} 62%, ${c.card})`);
  style.setProperty("--border", `color-mix(in srgb, ${text} 14%, ${c.card})`);
  style.setProperty("--fill", `color-mix(in srgb, ${text} 5%, ${c.card})`);
  style.setProperty("--page-text", isDark(c.bg) ? "#f3efff" : "#1b1033");
  style.setProperty("color-scheme", isDark(c.card) ? "dark" : "light");
  syncPageEdge();
}

// "#rrggbb" mixed with another color (t = share of the other one, 0..1).
function mixHex(hex, other, t) {
  const ch = (h, i) => parseInt(h.slice(i, i + 2), 16);
  return "#" + [1, 3, 5].map((i) => Math.round(ch(hex, i) * (1 - t) + ch(other, i) * t).toString(16).padStart(2, "0")).join("");
}

// A page background that belongs with the cards: the card color, slightly deeper (like the built-in themes).
function matchingBg(c) {
  return isDark(c.card) ? mixHex(c.card, "#000000", 0.4) : mixHex(mixHex(c.card, "#000000", 0.05), c.accent, 0.05);
}

// The average color of the background photo, so the page edges (phone status and navigation bars,
// overscroll) melt into the blurred picture instead of showing the plain page color.
const photoTints = new Map();
let bgUrl = null;
function loadPhotoTint(url) {
  if (photoTints.has(url)) return;
  photoTints.set(url, null);
  const img = new Image();
  img.onload = () => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 24;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.filter = "saturate(1.3)"; // like the blurred backdrop
      ctx.drawImage(img, 0, 0, 24, 24);
      const px = ctx.getImageData(0, 0, 24, 24).data;
      const sum = [0, 0, 0];
      for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += px[i + k];
      const n = px.length / 4;
      photoTints.set(url, "#" + sum.map((v) => Math.round(v / n).toString(16).padStart(2, "0")).join(""));
      if (url === bgUrl) syncPageEdge();
    } catch {}
  };
  img.src = url;
}

// Paints what is around the page (canvas, theme-color) to match what is on screen:
// the darkened photo when there is one, else the page background.
function syncPageEdge() {
  const tint = bgUrl && photoTints.get(bgUrl);
  const root = document.documentElement.style;
  let top;
  if (tint) {
    // Same darkening as the gradient over the photo: 15% at the top, 45% at the bottom.
    top = mixHex(tint, "#000000", 0.15);
    root.setProperty("--photo-bg", mixHex(tint, "#000000", 0.45));
  } else {
    root.removeProperty("--photo-bg");
    top = getComputedStyle(document.body).getPropertyValue("--bg").trim() || "#111014";
  }
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.append(meta);
  }
  meta.content = top;
}

// ---------- background picture ----------

function backgroundUrl(eventId, version) {
  return `/api/parties/${eventId}/background?v=${version}`;
}

// Shows the event's picture behind the page, or the plain background when version is 0.
function setBackground(eventId, version) {
  const on = !!(eventId && version);
  document.body.classList.toggle("has-bg", on);
  bgUrl = on ? backgroundUrl(eventId, version) : null;
  if (on) {
    document.body.style.setProperty("--bg-image", `url("${bgUrl}")`);
    loadPhotoTint(bgUrl);
  } else document.body.style.removeProperty("--bg-image");
  syncPageEdge();
}

// Shrinks a photo to at most 1600px and re-encodes it as JPEG (well under 1 MB).
async function resizeImage(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  for (const quality of [0.82, 0.65, 0.5]) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= 950_000) return blob;
  }
  throw new Error(t("Cette image est trop lourde, essayez-en une autre."));
}

async function uploadBackground(eventId, token, blob) {
  let res;
  try {
    res = await fetch(`/api/parties/${eventId}/background`, {
      method: "PUT",
      headers: { "Content-Type": blob.type, Authorization: `Bearer ${token}`, "X-Lang": LANG },
      body: blob,
    });
  } catch {
    throw new Error(t("Impossible de joindre le serveur. Vérifiez votre connexion."));
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || t("Erreur ({status})", { status: res.status }));
  return data;
}

// ---------- per-card style (host) ----------
// Each card gets a small "Aa" button that opens a sheet with just that card's fonts and colors.

let closeCardStyle = () => {};
let openCardStyle = () => {};
document.addEventListener("click", (ev) => {
  const btn = ev.target.closest("[data-card-edit]");
  if (btn) openCardStyle(btn.dataset.cardEdit);
});

// Adds the "Aa" buttons (hosts only). Called again after live blocks are swapped.
function addCardButtons() {
  if (!space.data?.me?.isHost) return;
  for (const el of app.querySelectorAll("[data-card]")) {
    if (el.querySelector(":scope > .card-edit")) continue;
    const name = t(CARDS.find(([k]) => k === el.dataset.card)?.[1] || "");
    el.insertAdjacentHTML(
      "beforeend",
      `<button type="button" class="card-edit" data-card-edit="${el.dataset.card}" aria-label="${esc(t("Style et disposition : {name}", { name }))}" title="${esc(t("Style et disposition"))}">Aa</button>`,
    );
  }
}

function setupCardStyle(eventId, token) {
  const panel = document.getElementById("card-style");
  const controls = [...panel.querySelectorAll("[data-prop]")];
  let key = null;
  let cards = {};
  const saved = () => space.data.event.color;
  const withCards = () => serializeStyle({ ...parseStyle(saved()), cards });
  const cardEl = () => app.querySelector(`[data-card="${key}"]`);

  // Puts the card's values in the controls. Unset colors show what the card uses now.
  function fill() {
    const el = cardEl();
    const shown = (sel) => {
      const target = (sel && el?.querySelector(sel)) || el || document.body;
      const [r, g, b] = getComputedStyle(target).color.match(/\d+/g).map(Number);
      return "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("");
    };
    const current = cards[key] || {};
    for (const control of controls) {
      const prop = control.dataset.prop;
      if (CARD_PROPS[prop] === "font") control.value = current[prop] || "";
      else control.value = current[prop] || shown(prop === "title" ? "h1, h2" : "");
      panel.querySelector(`[data-auto="${prop}"]`)?.toggleAttribute("hidden", !current[prop]);
    }
    const layoutRow = panel.querySelector("#card-layout");
    layoutRow.hidden = !LAYOUT_CARDS.includes(key);
    for (const b of layoutRow.querySelectorAll("[data-size]")) b.setAttribute("aria-pressed", String((current.size || "") === b.dataset.size));
    const shownOrder = cardOrder(cards).filter((k) => app.querySelector(`[data-card="${k}"]`));
    const at = shownOrder.indexOf(key);
    layoutRow.querySelector('[data-move="-1"]').disabled = at <= 0;
    layoutRow.querySelector('[data-move="1"]').disabled = at < 0 || at >= shownOrder.length - 1;
    panel.querySelector("#half-hint").hidden = !(current.size === "half" && soloHalves(cards).has(key));
  }
  const setProp = (prop, value) => {
    const next = { ...cards[key], [prop]: value };
    if (!value) delete next[prop];
    cards = { ...cards, [key]: next };
    applyColor(withCards());
    fill();
  };

  closeCardStyle = () => {
    panel.hidden = true;
    cardEl()?.classList.remove("card-editing");
    key = null;
    editingCard = null;
    applyColor(saved()); // drop the unsaved preview
  };
  openCardStyle = (k) => {
    const picker = document.getElementById("color-picker");
    if (picker && !picker.hidden) document.getElementById("color-open").click(); // one menu at a time
    if (key) closeCardStyle();
    key = k;
    editingCard = k;
    cards = parseStyle(saved()).cards;
    loadFonts(Object.keys(FONTS)); // so each choice shows right away
    panel.querySelector("#card-style-title").textContent = `Aa · ${t(CARDS.find(([c]) => c === k)?.[1] || "")}`;
    panel.hidden = false;
    const el = cardEl();
    el?.classList.add("card-editing");
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 70, behavior: "smooth" });
    fill();
  };

  for (const control of controls) {
    control.addEventListener(control.tagName === "SELECT" ? "change" : "input", () => setProp(control.dataset.prop, control.value.toLowerCase()));
  }
  for (const btn of panel.querySelectorAll("[data-auto]")) btn.addEventListener("click", () => setProp(btn.dataset.auto, ""));
  for (const btn of panel.querySelectorAll("[data-size]")) btn.addEventListener("click", () => setProp("size", btn.dataset.size));
  // Swaps the card with its visible neighbour, then stores every card's position.
  for (const btn of panel.querySelectorAll("[data-move]")) {
    btn.addEventListener("click", () => {
      const order = cardOrder(cards);
      const shown = order.filter((k) => app.querySelector(`[data-card="${k}"]`));
      const other = shown[shown.indexOf(key) + Number(btn.dataset.move)];
      if (!other) return;
      const i = order.indexOf(key), j = order.indexOf(other);
      [order[i], order[j]] = [order[j], order[i]];
      cards = Object.fromEntries([...Object.entries(cards), ...order.map((k, n) => [k, { ...cards[k], order: n }])]);
      applyColor(withCards());
      fill();
      cardEl()?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }
  panel.querySelector("#card-reset").addEventListener("click", () => {
    const { [key]: _, ...rest } = cards;
    cards = rest;
    applyColor(withCards());
    fill();
  });
  panel.querySelector("#card-style-close").addEventListener("click", closeCardStyle);
  const saveBtn = panel.querySelector("#card-style-save");
  saveBtn.addEventListener("click", () =>
    withBusy(saveBtn, async () => {
      const data = await api(`/parties/${eventId}/color`, { method: "PUT", body: { color: withCards() }, token });
      key = null;
      editingCard = null;
      renderSpace(eventId, data);
      toast(t("Style enregistré"));
    }),
  );
  addCardButtons();
}

// Organizer-only floating buttons on the event page: pick a photo / remove it.
function setupBackgroundControl(eventId, token) {
  const picker = document.getElementById("color-picker");
  const open = document.getElementById("color-open");
  open.addEventListener("click", () => {
    picker.hidden = !picker.hidden;
    open.setAttribute("aria-expanded", String(!picker.hidden));
  });
  // What the host is editing: starts from the saved value, previewed live, saved as a whole.
  let style = parseStyle(space.data.event.color);
  const preview = () => applyColor(serializeStyle(style));
  open.addEventListener("click", () => {
    if (picker.hidden) {
      style = parseStyle(space.data.event.color); // closed without saving: drop the preview
      applyColor(space.data.event.color);
    } else {
      document.getElementById("card-style").hidden || closeCardStyle();
    }
  });
  const save = (btn) =>
    withBusy(btn, async () => {
      renderSpace(eventId, await api(`/parties/${eventId}/color`, { method: "PUT", body: { color: serializeStyle(style) }, token }));
      toast(t("Couleurs mises à jour"));
    });
  picker.addEventListener("click", (ev) => {
    const swatch = ev.target.closest("[data-color]");
    if (!swatch) return;
    style = { ...style, theme: swatch.dataset.color, custom: null };
    preview();
    save(swatch);
  });
  const inputs = [...picker.querySelectorAll("input[data-key]")];
  for (const input of inputs) {
    input.addEventListener("input", () => {
      style = { ...style, custom: Object.fromEntries(inputs.map((i) => [i.dataset.key, i.value.toLowerCase()])) };
      preview();
    });
  }
  // Picks a page background that goes with the current cards and accent.
  document.getElementById("bg-match").addEventListener("click", (ev) => {
    ev.preventDefault(); // don't open the color input of the label
    const current = Object.fromEntries(inputs.map((i) => [i.dataset.key, i.value.toLowerCase()]));
    inputs.find((i) => i.dataset.key === "bg").value = matchingBg(current);
    style = { ...style, custom: Object.fromEntries(inputs.map((i) => [i.dataset.key, i.value.toLowerCase()])) };
    preview();
  });
  const saveAll = document.getElementById("color-save");
  saveAll.addEventListener("click", () => save(saveAll));

  const fileInput = document.getElementById("bg-file");
  const change = document.getElementById("bg-change");
  change.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    if (!file) return;
    withBusy(change, async () => {
      change.textContent = t("Envoi…");
      try {
        renderSpace(eventId, await uploadBackground(eventId, token, await resizeImage(file)));
        toast(t("Image de fond mise à jour"));
      } finally {
        change.innerHTML = `${icon("image")} ${t("Changer le fond")}`;
      }
    });
  });
  document.getElementById("bg-remove")?.addEventListener("click", (ev) => {
    if (!confirm(t("Retirer l'image de fond ?"))) return;
    withBusy(ev.currentTarget, async () => {
      renderSpace(eventId, await api(`/parties/${eventId}/background`, { method: "DELETE", token }));
      toast(t("Image de fond retirée"));
    });
  });
}

// ---------- home: create event + your events ----------

function renderHome() {
  setBackground(null, 0);
  applyColor("");
  document.title = "Party Invite";
  const store = loadStore();
  const today = new Date().toISOString().slice(0, 10);
  const count = Object.keys(store.events).length;

  app.innerHTML = `
    ${count ? `<nav class="topbar"><span></span><span class="topbar-right"><a href="/mes-evenements">${icon("calendar")} ${t("Mes événements")} <span class="count">${count}</span></a>${langSwitch()}</span></nav>` : `<nav class="topbar lang-only">${langSwitch()}</nav>`}
    <header class="hero">
      <div class="hero-icon">${icon("party")}</div>
      <h1>${t("Organisez une soirée")}</h1>
      <p class="muted">${t("Créez un événement, partagez un lien. Les invités rejoignent avec leur prénom, sans appli ni compte.")}</p>
    </header>

    <form id="create" class="card stack" autocomplete="off">
      <label>${t("C'est quoi l'occasion ?")}
        <input name="title" required maxlength="120" placeholder="${esc(t("Soirée d'anniversaire"))}">
      </label>
      <div class="row">
        <label>${t("Date")} <input name="date" type="date" required min="${today}"></label>
        <label>${t("Heure")} <input name="time" type="time"></label>
      </div>
      <label>${t("Adresse")}
        <input name="address" maxlength="300" placeholder="${esc(t("Rue, ville"))}">
      </label>
      <label>${t("Détails")} <span class="muted">${t("(facultatif)")}</span>
        <textarea name="description" rows="3" maxlength="2000" placeholder="${esc(t("Apportez une bouteille, déguisements bienvenus…"))}"></textarea>
      </label>
      ${extraFields()}
      <label>${t("Votre prénom")}
        <input name="hostName" required maxlength="40" placeholder="${esc(t("Pour que les invités sachent qui reçoit"))}" value="${esc(store.lastName)}">
      </label>
      <button class="primary" type="submit">${t("Créer l'événement et obtenir le lien")}</button>
    </form>
    ${siteFooter()}
  `;

  const form = document.getElementById("create");
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    withBusy(form.querySelector("button"), async () => {
      const { eventId, guest } = await api("/parties", { method: "POST", body: data });
      setIdentity(eventId, {
        guestId: guest.id,
        token: guest.token,
        name: data.hostName.trim(),
        title: data.title.trim(),
        date: data.date,
        time: data.time,
        isHost: true,
        justCreated: true,
      });
      navigate(`/e/${eventId}`);
    });
  });
}

// ---------- my events ----------

function renderMine() {
  setBackground(null, 0);
  applyColor("");
  document.title = `${t("Mes événements")} · Party Invite`;
  const today = new Date().toISOString().slice(0, 10);

  const draw = (events, offline = false) => {
    const sorted = [...events].sort((a, b) => `${a.date} ${a.time || ""}`.localeCompare(`${b.date} ${b.time || ""}`));
    const item = (e) => `<li><a class="event-link ${e.date && e.date < today ? "past" : ""}" href="/e/${esc(e.id)}">
        <strong>${esc(e.title || t("Événement sans titre"))}</strong>
        <span class="muted small">${esc(formatWhen(e.date, e.time))}${e.date && e.date >= today ? ` · ${esc(countdown(e.date))}` : ""}</span>
        ${e.going ? `<span class="muted small">${icon("users")} ${tn(e.going, "{n} vient", "{n} viennent")}</span>` : ""}
        ${!e.isHost && e.rsvp ? `<span class="small">${icon(RSVP_ICON[e.rsvp])} ${t(RSVP_LABELS[e.rsvp])}</span>` : ""}
      </a></li>`;
    // Upcoming first (soonest on top), then past events (most recent on top).
    const ordered = (list) => [...list.filter((e) => !e.date || e.date >= today), ...list.filter((e) => e.date && e.date < today).reverse()];
    const section = (title, list, empty) => `<section class="stack">
        <h2>${title} <span class="count">${list.length}</span></h2>
        ${list.length ? `<ul class="events">${ordered(list).map(item).join("")}</ul>` : `<p class="muted small">${empty}</p>`}
      </section>`;
    app.innerHTML = `
      <nav class="topbar"><a href="/">← ${t("Créer un événement")}</a>${langSwitch()}</nav>
      <header class="hero"><div class="hero-icon">${icon("calendar")}</div><h1>${t("Mes événements")}</h1>
        <p class="muted small">${t("Les événements que vous avez ouverts dans ce navigateur.")}</p></header>
      ${offline ? `<p class="muted small center">${t("Hors ligne : liste enregistrée sur cet appareil.")}</p>` : ""}
      ${section(`${icon("crown")} ${t("J'organise")}`, sorted.filter((e) => e.isHost), t(`Aucun pour l'instant. <a href="/">Créez un événement</a> !`))}
      ${section(`${icon("mail")} ${t("Je suis invité·e")}`, sorted.filter((e) => !e.isHost), t("Quand quelqu'un vous envoie un lien et que vous le rejoignez, il apparaîtra ici."))}
      ${siteFooter()}
    `;
  };

  const store = loadStore();
  const local = Object.entries(store.events).map(([id, e]) => ({ id, ...e }));
  draw(local);
  const tokens = local.map((e) => e.token).filter(Boolean);
  if (!tokens.length) return;
  api("/mine", { method: "POST", body: { tokens } })
    .then(({ events }) => {
      if (location.pathname !== "/mes-evenements") return;
      // Forget events that were deleted (or whose token no longer works), refresh the rest.
      const alive = new Set(events.map((e) => e.id));
      for (const e of local) if (e.token && !alive.has(e.id)) forgetIdentity(e.id);
      for (const e of events) setIdentity(e.id, { title: e.title, date: e.date, time: e.time, isHost: e.isHost });
      draw(events);
    })
    .catch(() => {
      if (location.pathname === "/mes-evenements") draw(local, true);
    });
}

// ---------- event page ----------

async function renderEvent(eventId, linkToken) {
  const identity = getIdentity(eventId);
  let data;
  try {
    if (linkToken && linkToken !== identity?.token) {
      const done = await openPersonalLink(eventId, linkToken, identity);
      if (done) return;
    }
    data = await api(`/parties/${eventId}`, { token: identity?.token });
  } catch (err) {
    return renderMessage(err.status === 404 ? t("Cet événement n'existe pas (ou le lien est incomplet).") : err.message);
  }

  if (data.preview) {
    // Token missing or no longer valid: ask for a name.
    // (A removed guest keeps their token: the server recognises it and refuses a new join.)
    if (identity && !data.preview.removed) forgetIdentity(eventId);
    return renderJoin(eventId, data.preview);
  }
  renderSpace(eventId, data);
}

// A personal link was opened: become that guest in this browser when the server knows the token.
// Returns true when the page has been drawn, false to carry on as if the link were the plain one.
async function openPersonalLink(eventId, linkToken, identity) {
  const data = await api(`/parties/${eventId}`, { token: linkToken });
  if (data.preview) {
    // Not a guest's token (any more). What this browser already had stays as it was.
    // A removed guest with nothing else here gets the "you were removed" screen.
    if (!identity && data.preview.removed) {
      renderJoin(eventId, data.preview);
      return true;
    }
    toast(t("Ce lien personnel ne fonctionne plus."), 4000);
    return false;
  }
  if (identity?.token && identity.guestId !== data.me.id) {
    // This browser is already someone else here: ask before switching, if that someone still works.
    const current = await api(`/parties/${eventId}`, { token: identity.token });
    if (current.me && current.me.id !== data.me.id) {
      if (!confirm(t("Ce navigateur est déjà dans cet événement en tant que {current}. Continuer en tant que {name} ?", { current: current.me.name, name: data.me.name }))) {
        renderSpace(eventId, current);
        return true;
      }
    }
    forgetIdentity(eventId); // the other guest's notification marker doesn't carry over
  }
  const { event, me } = data;
  setIdentity(eventId, { guestId: me.id, token: linkToken, name: me.name, title: event.title, date: event.date, time: event.time, isHost: me.isHost });
  renderSpace(eventId, data);
  toast(t("Vous êtes connecté·e en tant que {name}", { name: me.name }), 4000);
  return true;
}

function renderJoin(eventId, preview) {
  setBackground(eventId, preview.background_version);
  applyColor(preview.color);
  document.title = `${preview.title} · Party Invite`;
  const store = loadStore();
  // The server joins co-hosts' names with " et ", whatever the language.
  const hosts = (preview.hostName || "").replaceAll(" et ", t(" et "));
  app.innerHTML = `
    <nav class="topbar lang-only">${langSwitch()}</nav>
    ${eventHero(
      eventId,
      preview,
      `<p class="hero-invite">${icon("mail")} ${hosts ? (hosts.includes(t(" et ")) ? t("{name} vous invitent à", { name: esc(hosts) }) : t("{name} vous invite à", { name: esc(hosts) })) : t("Vous êtes invité·e à")}</p>`,
    )}
    ${preview.removed ? `
    <div class="card stack center">
      <p><strong>${t("Vous ne faites plus partie de cet événement.")}</strong></p>
      <p class="muted small">${t("L'organisateur vous a retiré de la liste des invités. Contactez-le si c'est une erreur.")}</p>
      <p class="muted small">${t("Vous êtes encore dans l'événement sur un autre téléphone ou navigateur ? Ouvrez ici votre lien personnel.")}</p>
    </div>` : preview.closed ? `
    <div class="card stack center">
      <p><strong>${t("Cette soirée est passée.")}</strong></p>
      <p class="muted small">${t("Seuls les invités qui s'étaient inscrits peuvent encore ouvrir la page. Ouvrez votre lien personnel, ou le lien depuis le téléphone ou le navigateur que vous aviez utilisé. Sinon, demandez à l'organisateur.")}</p>
    </div>` : preview.locked ? `
    <div class="card stack center">
      <p><strong>${t("Les inscriptions sont fermées.")}</strong></p>
      <p class="muted small">${t("L'organisateur a fermé l'événement aux nouveaux invités. Déjà inscrit·e ? Ouvrez votre lien personnel, ou le lien depuis le téléphone ou le navigateur que vous aviez utilisé.")}</p>
    </div>` : `
    ${preview.going ? `<p class="center muted small going-line">${icon("users")} ${tn(preview.going, "{n} personne vient déjà", "{n} personnes viennent déjà")}</p>` : ""}
    <form id="join" class="card stack" autocomplete="off">
      <label>${t("Comment vous appelez-vous ?")}
        <input name="name" required maxlength="40" placeholder="${esc(t("Votre prénom"))}" value="${esc(store.lastName)}" autofocus>
      </label>
      <button class="primary" type="submit">${t("Rejoindre la soirée")}</button>
      <p class="muted small center">${t("Pas besoin de compte. Ce navigateur se souviendra de vous.")}</p>
    </form>`}
    ${siteFooter()}
  `;
  const form = document.getElementById("join");
  if (!form) return;
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const name = new FormData(form).get("name").trim();
    withBusy(form.querySelector("button"), async () => {
      const { guest } = await api(`/parties/${eventId}/join`, { method: "POST", body: { name } });
      setIdentity(eventId, { guestId: guest.id, token: guest.token, name, title: preview.title, date: preview.date, time: preview.time, isHost: false });
      renderEvent(eventId);
    });
  });
}

// French text, shown through t().
const RSVP_LABELS = { going: "Je viens", maybe: "Peut-être", not_going: "Je ne peux pas" };
const RSVP_ICON = { going: "check", maybe: "help", not_going: "x" };
// Button labels answer the card's question "Vous venez ?", so they stay short and balanced.
const RSVP_SHORT = { going: "Oui", maybe: "Peut-être", not_going: "Non" };

// ---------- plus-ones ----------
// Each guest can bring companions (g.plusOnes: one name per companion, "" = no name).
// They only count while the guest says "Oui" or "Peut-être".
const PLUS_ONES_CAP = 10; // the server's per-guest cap, also the host's "Sans limite"
const PLUS_ONES_CHOICES = [[0, "Aucun"], [1, "+1"], [2, "+2"], [3, "+3"], [5, "+5"], [PLUS_ONES_CAP, "Sans limite"]];
const comingWith = (g) => (g.rsvp === "going" || g.rsvp === "maybe" ? g.plusOnes || [] : []);
const headcount = (list) => list.reduce((n, g) => n + 1 + comingWith(g).length, 0);
const andList = (parts) => (parts.length > 1 ? `${parts.slice(0, -1).join(", ")}${t(" et ")}${parts.at(-1)}` : parts[0] || "");

// "Léa, Tom et 1 autre personne" / "2 personnes"
function companionsText(names) {
  const named = names.map((n) => n.trim()).filter(Boolean);
  const unnamed = names.length - named.length;
  if (!unnamed) return andList(named);
  return andList([...named, named.length ? tn(unnamed, "{n} autre personne", "{n} autre personnes") : tn(unnamed, "{n} personne", "{n} personnes")]);
}

// How many companions I may bring: the host's rule, hosts themselves only the app's cap.
const plusOnesLimit = (data) => (data.me.isHost ? PLUS_ONES_CAP : data.plusOnes?.max ?? 0);

function plusOnesHtml(data) {
  const { me } = data;
  if (!data.plusOnes?.enabled || (me.rsvp !== "going" && me.rsvp !== "maybe")) return "";
  const mine = me.plusOnes || [];
  const limit = plusOnesLimit(data);
  if (!limit && !mine.length) return "";
  const n = mine.length;
  const named = mine.some((x) => x.trim());
  return `<div class="plus-ones">
      <div class="plus-row">
        <span class="plus-label">${icon("userPlus")}<span>${n ? tn(n, "Avec {n} personne", "Avec {n} personnes") : t("Avec quelqu'un&nbsp;?")}</span></span>
        <div class="stepper" role="group" aria-label="${esc(t("Nombre d'accompagnants"))}">
          <button type="button" data-plus="-1" aria-label="${esc(t("Une personne de moins"))}" ${n ? "" : "disabled data-off"}>${icon("minus")}</button>
          <output aria-live="polite">+${n}</output>
          <button type="button" data-plus="1" aria-label="${esc(t("Une personne de plus"))}" ${n >= limit ? "disabled data-off" : ""}>${icon("plus")}</button>
        </div>
      </div>
      ${
        n
          ? `<button type="button" class="plus-names" id="plus-names">${named ? `<span>${esc(companionsText(mine))}</span><span class="plus-edit">${icon("pencil")}<span>${t("Modifier")}</span></span>` : `<span class="muted">${t("Prénoms facultatifs")}</span><span class="plus-edit">${icon("pencil")}<span>${t("Ajouter")}</span></span>`}</button>`
          : limit < PLUS_ONES_CAP
            ? `<p class="muted small plus-hint">${tn(limit, "Jusqu'à {n} accompagnant par invité.", "Jusqu'à {n} accompagnants par invité.")}</p>`
            : ""
      }
      ${n > limit ? `<p class="muted small plus-hint">${limit ? t("L'hôte limite maintenant à +{n} par invité.", { n: limit }) : t("L'hôte limite maintenant à aucun accompagnant par invité.")}</p>` : ""}
    </div>`;
}

async function savePlusOnes(eventId, token, names) {
  renderSpace(eventId, await api(`/parties/${eventId}/plus-ones`, { method: "PUT", body: { names }, token }));
}

// Names of the people who come with me, all optional.
function plusOnesDialog(eventId, token) {
  const limit = plusOnesLimit(space.data);
  const names = [...(space.data.me.plusOnes || [])];
  const dlg = document.createElement("dialog");
  dlg.className = "card guest-menu plus-dialog";
  const draw = () => {
    dlg.innerHTML = `
      <h2>${icon("userPlus")} ${t("Qui vient avec vous&nbsp;?")}</h2>
      <p class="muted small">${t("Les prénoms sont facultatifs : ils apparaîtront dans la liste des invités.")}</p>
      <form method="dialog" class="plus-form">
        ${names
          .map(
            (n, i) => `<div class="plus-name-row">
              <input name="n${i}" value="${esc(n)}" maxlength="40" placeholder="${esc(t("Prénom de la personne {n}", { n: i + 1 }))}" aria-label="${esc(t("Prénom de la personne {n}", { n: i + 1 }))}" autocomplete="off" enterkeyhint="${i === names.length - 1 ? "done" : "next"}">
              <button type="button" class="icon-btn" data-remove="${i}" aria-label="${esc(t("Retirer la personne {n}", { n: i + 1 }))}">${icon("x")}</button>
            </div>`,
          )
          .join("")}
        ${names.length < limit ? `<button type="button" class="link small plus-add" data-add>${icon("plus")} ${t("Ajouter une personne")}</button>` : ""}
        <button class="primary" type="submit">${t("Enregistrer")}</button>
        <button type="button" class="link" data-close>${t("Annuler")}</button>
      </form>`;
  };
  const read = () => names.forEach((_, i) => (names[i] = dlg.querySelector(`[name="n${i}"]`)?.value ?? names[i]));
  draw();
  document.body.append(dlg);
  dlg.addEventListener("close", () => dlg.remove());
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg || e.target.closest("[data-close]")) return dlg.close();
    const remove = e.target.closest("[data-remove]");
    const add = e.target.closest("[data-add]");
    if (!remove && !add) return;
    read();
    if (remove) names.splice(Number(remove.dataset.remove), 1);
    else names.push("");
    draw();
    dlg.querySelector(add ? `[name="n${names.length - 1}"]` : "input")?.focus();
  });
  dlg.addEventListener("submit", (e) => {
    e.preventDefault();
    read();
    withBusy(dlg.querySelector('button[type="submit"]'), async () => {
      try {
        await savePlusOnes(eventId, token, names.map((n) => n.trim()));
        dlg.close();
      } catch (err) {
        toast(err.message);
      }
    });
  });
  dlg.showModal();
  if (!names.some((n) => n.trim())) dlg.querySelector("input")?.focus();
}

// Marks a rendered block so live updates can swap it on its own (see patchSpace).
function live(key, html) {
  return html ? html.replace(/^(\s*<[a-z]+)/, `$1 data-live="${key}"`) : "";
}

function renderSpace(eventId, data) {
  const { event, me } = data;
  setBackground(eventId, event.background_version);
  applyColor(event.color);
  const identity = getIdentity(eventId);
  // Re-rendering (after an RSVP, a live update…) must not lose what is being typed.
  const draft = space?.eventId === eventId ? captureDraft() : null;
  // Keep the local copy fresh for "Your events".
  setIdentity(eventId, { name: me.name, title: event.title, date: event.date, time: event.time, isHost: me.isHost, justCreated: false });
  document.title = `${event.title} · Party Invite`;
  const html = spaceHtml(eventId, data, identity);
  app.innerHTML = html;
  if (space?.eventId !== eventId) liveFullAt = Date.now(); // a page that just opened has everything
  const comments = setupComments(eventId, me, data, identity.token, data.guests || []);
  space = { eventId, data, token: identity.token, parts: liveParts(html), comments, list: document.getElementById("comments") };
  for (const key of space.parts.keys()) bindLive(key);
  bindFrame();
  if (draft) restoreDraft(draft);
  startLiveUpdates();
}

function spaceHtml(eventId, data, identity) {
  const { event, me, guests } = data;

  const groups = { going: [], maybe: [], not_going: [], none: [] };
  for (const g of guests) groups[g.rsvp || "none"].push(g);
  // Companions follow the guest they come with: named ones as their own chip, the rest as "+N".
  const companions = (g) => {
    const list = comingWith(g);
    const named = list.map((n) => n.trim()).filter(Boolean);
    const unnamed = list.length - named.length;
    const by = esc(g.id === me.id ? t("vous") : g.name);
    return [
      ...named.map((n) => `<li class="companion" title="${t("Vient avec {name}", { name: by })}">${avatar(n, "sm")}${esc(n)} <span class="badge">${t("avec {name}", { name: by })}</span></li>`),
      unnamed ? `<li class="companion anon" title="${tn(unnamed, "{n} personne avec {name}", "{n} personnes avec {name}", { name: by })}"><span class="avatar sm more">+${unnamed}</span><span class="badge">${t("avec {name}", { name: by })}</span></li>` : "",
    ].join("");
  };
  const guestList = (key, label) =>
    groups[key].length
      ? `<div class="guest-group"><h3>${label} <span class="count">${headcount(groups[key])}</span></h3>
         <ul class="guests">${groups[key]
           .map(
             (g) => {
               const inner = `${avatar(g.name, "sm")}${esc(g.name)}${g.isHost ? ` <span class="badge">${t("hôte")}</span>` : ""}${g.id === me.id ? ` <span class="badge you">${t("vous")}</span>` : ""}`;
               return (me.isHost && g.id !== me.id
                 ? `<li><button class="guest-chip" data-host-toggle="${esc(g.id)}" data-name="${esc(g.name)}" data-is-host="${g.isHost ? 1 : 0}">${inner}</button></li>`
                 : `<li>${inner}</li>`) + companions(g);
             },
           )
           .join("")}</ul></div>`
      : "";
  const plusMax = data.plusOnes?.max ?? 0;
  const plusChoices = PLUS_ONES_CHOICES.some(([v]) => v === plusMax) ? PLUS_ONES_CHOICES : [...PLUS_ONES_CHOICES, [plusMax, `+${plusMax}`]].sort((a, b) => a[0] - b[0]);
  const style = parseStyle(event.color);
  const locked = !!data.joining?.locked; // the host closed the event to new guests

  return `
    <nav class="topbar"><a href="/mes-evenements">← ${t("Mes événements")}</a><span class="topbar-right"><button type="button" class="hello" id="rename" aria-label="${esc(t("Changer mon prénom"))}" title="${esc(t("Changer mon prénom"))}">${avatar(me.name, "sm")} <span class="hello-name">${t("Salut {name}", { name: esc(me.name) })}</span>${icon("pencil")}</button>${langSwitch()}<button class="bell" id="bell" aria-expanded="false" aria-label="${esc(t("Notifications"))}">${icon("bell")}<span class="bell-count" id="bell-count" hidden></span></button></span></nav>
    <div class="notif-panel card" id="notif-panel" hidden></div>

    ${live("hero", eventHero(
      eventId,
      event,
      groups.going.length
        ? `<p class="hero-going">${faces(groups.going)} <span>${tn(headcount(groups.going), "{n} vient", "{n} viennent")}</span></p>`
        : "",
    ))}

    ${
      me.isHost
        ? `<section data-live="share" class="card share ${identity?.justCreated ? "highlight" : ""}">
            <h2>${identity?.justCreated ? t("Votre événement est en ligne&nbsp;!") : t("Invitez du monde")}</h2>
            ${
              locked
                ? `<p class="share-locked small">${icon("lock")} <span>${t("Événement fermé aux nouveaux invités : ce lien n'ouvre plus la page qu'aux personnes déjà inscrites.")}</span></p>`
                : `<p class="muted small">${t("Toute personne ayant ce lien peut rejoindre.")}</p>`
            }
            <div class="share-row">
              <input readonly value="${esc(shareUrl(eventId))}" id="share-url">
              <button id="copy">${t("Copier")}</button>
            </div>
            <div class="share-buttons">
              <a class="btn whatsapp" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`${event.title} ${shareUrl(eventId)}`)}">WhatsApp</a>
              <button id="native-share" hidden>${t("Partager…")}</button>
            </div>
            <label class="photo-setting join-setting small"><input type="checkbox" id="join-locked" ${locked ? "checked" : ""}>
              <span><span class="join-setting-title">${t("Fermer l'événement aux nouveaux invités")}</span>
              ${t("Les personnes déjà inscrites gardent l'accès. Le lien ne permet plus de rejoindre.")}</span></label>
          </section>`
        : ""
    }

    ${
      event.address || event.description || me.isHost || !partyOver(event.date)
        ? `<section data-live="info" data-card="info" class="card event-info">
            ${
              event.address
                ? `<div class="place">
                    <span class="place-icon">${icon("pin")}</span>
                    <span class="place-text"><span class="place-label">${t("Adresse")}</span><span class="place-name">${esc(event.address)}</span></span>
                  </div>
                  <a class="btn place-go" href="${mapsUrl(event.address)}" target="_blank" rel="noopener">${icon("route")} ${t("Itinéraire")}</a>`
                : ""
            }
            ${event.description ? `<p class="description">${esc(event.description)}</p>` : ""}
            ${partyOver(event.date) ? "" : `<button class="place-go add-calendar" id="add-calendar">${icon("calendar")} ${t("Ajouter au calendrier")}</button>`}
            ${me.isHost ? `<button class="edit-details" id="edit">${icon("pencil")} ${t("Modifier les détails")}</button>` : ""}
          </section>`
        : ""
    }

    <section data-live="rsvp" data-card="rsvp" class="card">
      <h2>${t("Vous venez&nbsp;?")}</h2>
      <p class="rsvp-status">${me.rsvp ? t("Votre réponse : <strong>{answer}</strong>", { answer: t(RSVP_LABELS[me.rsvp]) }) : t("Répondez en un geste, vous pourrez changer d'avis.")}</p>
      <div class="rsvp" role="group" aria-label="${esc(t("Votre réponse"))}">
        ${Object.keys(RSVP_LABELS)
          .map(
            (key) =>
              `<button data-rsvp="${key}" class="rsvp-${key} ${me.rsvp === key ? "selected" : ""}" aria-pressed="${me.rsvp === key}" aria-label="${esc(t(RSVP_LABELS[key]))}">
                <span class="rsvp-ic">${icon(RSVP_ICON[key])}</span>
                <span class="rsvp-label">${t(RSVP_SHORT[key])}</span>
              </button>`,
          )
          .join("")}
      </div>
      ${plusOnesHtml(data)}
    </section>

    <section data-live="guests" data-card="guests" class="card">
      <h2>${icon("users")} ${t("Invités")} <span class="count">${headcount(guests)}</span></h2>
      ${guestList("going", t("Viennent"))}
      ${guestList("maybe", t("Peut-être"))}
      ${guestList("not_going", t("Ne viennent pas"))}
      ${guestList("none", t("Pas encore répondu"))}
      ${
        me.isHost && data.plusOnes?.enabled
          ? `<label class="plus-setting small">${icon("userPlus")}<span>${t("Accompagnants par invité")}</span>
               <select id="plus-max">${plusChoices.map(([v, l]) => `<option value="${v}" ${v === plusMax ? "selected" : ""}>${l.startsWith("+") ? l : t(l)}</option>`).join("")}</select></label>`
          : ""
      }
      ${me.isHost && guests.length > 1 ? `<p class="muted small">${icon("crown")} ${t("Touchez un invité pour en faire un co-hôte, ou pour retirer un doublon.")}</p>` : ""}
    </section>

    ${itemsSection(data)}

    ${live("music", musicSection(event, me, data.spotify))}

    ${live("photos", photosSection(eventId, event, me, data.photos))}

    <section data-card="comments" class="card">
      <h2>${icon("message")} ${t("Commentaires")}</h2>
      <div id="pinned"></div>
      <ul class="comments" id="comments"></ul>
      <p class="muted small comments-hint">${matchMedia("(pointer: coarse)").matches ? t("Appui long sur un message pour réagir · glissez-le vers la droite pour répondre") : t("Survolez un message et cliquez sur ⋯ (ou clic droit) pour réagir ou répondre")}</p>
      <form id="comment-form" class="comment-form" autocomplete="off">
        <ul class="mention-list" id="mention-list" role="listbox" hidden></ul>
        <div class="reply-bar" id="reply-bar" hidden></div>
        <div class="attachments" id="attachments" hidden></div>
        <div class="comment-input" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${esc(t("Votre commentaire"))}" data-placeholder="${esc(t("Écrivez un mot… (@ pour taguer quelqu'un)"))}"></div>
        <div class="composer-bar">
          <button type="button" class="tool" id="emoji-open" aria-expanded="false" aria-label="${esc(t("Ajouter un emoji"))}" title="${esc(t("Emojis"))}">${icon("smile")}</button>
          ${data.gifs ? `<button type="button" class="tool gif-tool" id="gif-open" aria-expanded="false" aria-label="${esc(t("Ajouter un GIF"))}" title="${esc(t("GIFs"))}">GIF</button>` : ""}
          <button type="button" class="tool" id="mention-open" aria-label="${esc(t("Taguer quelqu'un"))}" title="${esc(t("Taguer quelqu'un"))}">@</button>
          ${data.pictures ? `<button type="button" class="tool" id="pic-open" aria-label="${esc(t("Ajouter une photo ou un GIF"))}" title="${esc(t("Photo ou GIF du téléphone"))}">${icon("camera")}</button><input type="file" id="pic-file" accept="image/*" multiple hidden>` : ""}
          <button class="primary" type="submit">${t("Envoyer")}</button>
        </div>
        <div class="emoji-panel" id="emoji-panel" hidden>
          ${EMOJIS.map((e) => `<button type="button" data-emoji="${e}">${e}</button>`).join("")}
        </div>
        ${
          data.gifs
            ? `<div class="gif-panel" id="gif-panel" hidden>
                <input type="search" id="gif-q" placeholder="${esc(t("Chercher un GIF (danse, champagne, fête…)"))}" enterkeyhint="search">
                <div class="gif-grid" id="gif-grid"></div>
                <p class="muted small gif-credit">${t("Touchez un GIF pour l'envoyer · Powered by GIPHY")}</p>
              </div>`
            : ""
        }
      </form>
    </section>

    <p class="center small self-links"><button class="link" id="personal-link">${icon("lock")} ${t("Mon lien personnel")}</button><a class="link" href="/confidentialite">${t("Confidentialité")}</a></p>

    ${
      me.isHost
        ? `<div class="color-picker" id="color-picker" hidden>
            <p class="small"><strong>${t("Thèmes")}</strong></p>
            <div class="swatches">
              ${Object.entries(COLORS)
                .map(
                  ([key, c]) =>
                    `<button class="swatch ${!style.custom && key === style.theme ? "selected" : ""}" data-color="${key}" style="--swatch:${c.accent};--swatch-bg:${c.bg}" aria-label="${esc(t(c.name))}" title="${esc(t(c.name))}"></button>`,
                )
                .join("")}
            </div>
            <p class="small"><strong>${t("Personnaliser")}</strong></p>
            <div class="custom-colors">
              ${[
                ["accent", t("Boutons et liens")],
                ["bg", t("Fond de la page")],
                ["card", t("Cartes")],
              ]
                .map(
                  ([key, label]) =>
                    `<label ${key === "bg" ? `class="bg-row"` : ""}><input type="color" data-key="${key}" value="${(style.custom || COLORS[style.theme])[key]}"> ${label}${
                      key === "bg" ? `<button type="button" class="link small" id="bg-match">${t("Assortir")}</button>` : ""
                    }</label>`,
                )
                .join("")}
              ${event.background_version ? `<p class="muted small bg-auto">${icon("image")} ${t("Fond de la page assorti à la photo")}</p>` : ""}
            </div>
            <button class="primary" id="color-save">${t("Enregistrer")}</button>
          </div>
          <div class="card-style-panel" id="card-style" hidden>
            <div class="card-style-head">
              <strong id="card-style-title"></strong>
              <button type="button" class="link small" id="card-style-close">${t("Fermer")}</button>
            </div>
            ${[
              ["title", t("Titre")],
              ["text", t("Texte")],
            ]
              .map(
                ([prop, label]) => `<div class="card-style-row">
                  <span class="card-style-label">${label}</span>
                  <select data-prop="${prop}Font" aria-label="${esc(t("Police : {what}", { what: label.toLowerCase() }))}"><option value="">${t("Police par défaut")}</option>${Object.entries(FONTS)
                    .map(([key, f]) => `<option value="${key}" style="font-family:${esc(f.css)}">${esc(t(f.name))}</option>`)
                    .join("")}</select>
                  <input type="color" data-prop="${prop}" aria-label="${esc(t("Couleur : {what}", { what: label.toLowerCase() }))}">
                  <button type="button" class="link small" data-auto="${prop}" title="${esc(t("Couleur par défaut"))}">${t("Auto")}</button>
                </div>`,
              )
              .join("")}
            <div class="card-layout-row" id="card-layout">
              <span class="card-style-label">${t("Taille")}</span>
              <div class="seg" role="group" aria-label="${esc(t("Largeur de la carte"))}">
                <button type="button" data-size="">${t("Pleine")}</button>
                <button type="button" data-size="half">${t("Moitié")}</button>
              </div>
              <button type="button" class="move" data-move="-1" aria-label="${esc(t("Monter la carte"))}" title="${esc(t("Monter"))}">↑</button>
              <button type="button" class="move" data-move="1" aria-label="${esc(t("Descendre la carte"))}" title="${esc(t("Descendre"))}">↓</button>
            </div>
            <p class="small half-hint" id="half-hint" hidden>${t("Mettez aussi la carte juste au-dessus ou en dessous en « Moitié » pour les placer côte à côte. Seule, elle reprend toute la largeur pour les invités.")}</p>
            <div class="card-style-actions">
              <button type="button" class="link small" id="card-reset">${t("Réinitialiser cette carte")}</button>
              <button class="primary" id="card-style-save">${t("Enregistrer")}</button>
            </div>
          </div>
          <div class="bg-control">
            <button class="bg-fab" id="color-open" aria-expanded="false">${icon("palette")} ${t("Couleurs")}</button>
            ${event.background_version ? `<button class="bg-fab" id="bg-remove" aria-label="${esc(t("Retirer l'image de fond"))}" title="${esc(t("Retirer l'image de fond"))}">${icon("x")}</button>` : ""}
            <button class="bg-fab" id="bg-change">${icon("image")} ${event.background_version ? t("Changer le fond") : t("Ajouter un fond")}</button>
            <input type="file" accept="image/*" id="bg-file" hidden>
          </div>`
        : ""
    }
  `;
}

// Wires up one live block. Called again whenever patchSpace swaps that block.
// Handlers read space.data so they always see the latest event.
function bindLive(key) {
  const { eventId, token } = space;
  const el = app.querySelector(`[data-live="${key}"]`);
  if (!el) return;
  if (key === "music") setupMusic(eventId, space.data, token);
  if (key === "songs") setupSongs(eventId, token, el);
  if (key === "photos") setupPhotos(eventId, token);
  if (key === "share") setupShare(eventId, token);
  if (key === "items") setupItems(eventId, token, el);
  if (key === "info") {
    el.querySelector("#edit")?.addEventListener("click", () => renderEdit(eventId, space.data));
    el.querySelector("#add-calendar")?.addEventListener("click", () => calendarDialog(eventId, token));
  }
  if (key === "guests") {
    for (const btn of el.querySelectorAll("[data-host-toggle]")) {
      btn.addEventListener("click", () => {
        const { guests } = space.data;
        const guest = guests.find((g) => g.id === btn.dataset.hostToggle);
        if (guest) guestMenu(eventId, guests, guest, token);
      });
    }
    const max = el.querySelector("#plus-max");
    max?.addEventListener("change", async () => {
      max.disabled = true;
      try {
        renderSpace(eventId, await api(`/parties/${eventId}/plus-ones-settings`, { method: "PUT", body: { max: Number(max.value) }, token }));
        toast(Number(max.value) ? t("Réglage enregistré") : t("Les invités viennent seuls"));
      } catch (err) {
        toast(err.message);
        max.disabled = false;
      }
    });
  }
  if (key === "rsvp") {
    for (const btn of el.querySelectorAll("[data-rsvp]")) {
      btn.addEventListener("click", () => setRsvp(btn.dataset.rsvp, btn));
    }
    for (const btn of el.querySelectorAll("[data-plus]")) {
      btn.addEventListener("click", () =>
        withBusy(btn, async () => {
          const names = [...(space.data.me.plusOnes || [])];
          if (btn.dataset.plus === "1") names.push("");
          else {
            const blank = names.lastIndexOf(""); // drop a nameless companion before a named one
            names.splice(blank >= 0 ? blank : names.length - 1, 1);
          }
          try {
            await savePlusOnes(eventId, token, names);
          } catch (err) {
            toast(err.message);
          }
        }),
      );
    }
    el.querySelector("#plus-names")?.addEventListener("click", () => plusOnesDialog(eventId, token));
  }
}

// ---------- RSVP, optimistic ----------
// A tap shows the new answer at once (button, guest list, headcount); the server is told
// in the background. Taps made while a request is on its way are merged: only the last
// answer is sent next, so the server always ends on what was tapped last. If the server
// says no, we go back to the last answer it accepted.

const rsvp = { pending: false, wanted: null, confirmed: null, changes: 0 };

// The event data as it looks with my answer set to `status` (and my plus-ones, if given).
function withMyRsvp(data, status, plusOnes) {
  const set = (g) => ({ ...g, rsvp: status, plusOnes: plusOnes ?? (status === "not_going" ? [] : g.plusOnes) });
  return { ...data, me: set(data.me), guests: (data.guests || []).map((g) => (g.id === data.me.id ? set(g) : g)) };
}

function setRsvp(status, btn) {
  if (!space) return;
  const { eventId, token } = space;
  const before = space.data.me.rsvp;
  if (status === before) return;
  if (!rsvp.pending) rsvp.confirmed = { rsvp: before, plusOnes: space.data.me.plusOnes || [] };
  rsvp.wanted = status;
  rsvp.changes++;
  patchSpace(withMyRsvp(space.data, status), "rsvp");
  if (status === "going") confetti(app.querySelector(`[data-rsvp="going"]`) || btn);
  if (rsvp.pending) return; // sent as soon as the current request is back
  sendRsvp(eventId, token);
}

async function sendRsvp(eventId, token) {
  rsvp.pending = true;
  let failed = null;
  let last = null;
  while (rsvp.wanted && rsvp.wanted !== rsvp.confirmed.rsvp) {
    const status = rsvp.wanted;
    try {
      last = await api(`/parties/${eventId}/rsvp`, { method: "PUT", body: { status }, token });
      rsvp.confirmed = { rsvp: last.me.rsvp, plusOnes: last.me.plusOnes || [] };
    } catch (err) {
      failed = err;
      break;
    }
  }
  rsvp.pending = false;
  rsvp.wanted = null;
  rsvp.changes++; // anything fetched before now is stale
  if (space?.eventId !== eventId) return;
  if (failed) {
    toast(failed.message);
    patchSpace(withMyRsvp(space.data, rsvp.confirmed.rsvp, rsvp.confirmed.plusOnes), "rsvp");
  } else if (last) patchSpace(last, "rsvp");
}

// Everything outside the live blocks: share box, comment box, host controls…
function bindFrame() {
  const { eventId, data, token } = space;
  const { event, me } = data;
  if (me.isHost) {
    setupBackgroundControl(eventId, token);
    setupCardStyle(eventId, token);
  }

  document.getElementById("rename").addEventListener("click", async () => {
    const name = prompt(t("Votre prénom"), me.name)?.trim();
    if (!name || name === me.name) return;
    try {
      renderSpace(eventId, await api(`/parties/${eventId}/me`, { method: "PATCH", body: { name }, token }));
    } catch (err) {
      toast(err.message);
    }
  });

  document.getElementById("personal-link").addEventListener("click", () => personalLinkDialog(eventId, token));
  setupItemAdd(eventId, token);
}

// The host's "Invitez du monde" card: the link, the share buttons and the switch that closes
// the event to new guests. A live block, so another host's change shows up without a reload.
function setupShare(eventId, token) {
  document.getElementById("copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(shareUrl(eventId));
    } catch {
      document.getElementById("share-url").select();
      document.execCommand("copy");
    }
    toast(t("Lien copié"));
  });
  const native = document.getElementById("native-share");
  if (navigator.share) {
    native.hidden = false;
    native.addEventListener("click", () => {
      const { title } = space.data.event;
      navigator.share({ title, text: title, url: shareUrl(eventId) }).catch(() => {});
    });
  }

  document.getElementById("join-locked").addEventListener("change", async (ev) => {
    const box = ev.currentTarget;
    box.disabled = true;
    try {
      const next = await api(`/parties/${eventId}/join-settings`, { method: "PUT", body: { locked: box.checked }, token });
      toast(box.checked ? t("L'événement est fermé aux nouveaux invités") : t("L'événement est rouvert aux nouveaux invités"));
      box.disabled = false;
      patchSpace(next, "share"); // forced: the box they just ticked has the focus
    } catch (err) {
      box.checked = !box.checked;
      box.disabled = false;
      toast(err.message);
    }
  });
}

// "Mon lien personnel": the link that opens this event as me on another phone or browser.
function personalLinkDialog(eventId, token) {
  const url = personalUrl(eventId, token);
  const dlg = document.createElement("dialog");
  dlg.className = "card guest-menu personal-dialog";
  dlg.innerHTML = `
    <h2>${icon("lock")} ${t("Mon lien personnel")}</h2>
    <p class="small">${t("Ce lien ouvre cet événement en tant que vous sur un autre téléphone ou navigateur.")}</p>
    <p class="small"><strong>${t("Gardez-le pour vous : toute personne qui l'a peut agir à votre place.")}</strong></p>
    <div class="share-row">
      <input readonly value="${esc(url)}" id="personal-url" aria-label="${esc(t("Mon lien personnel"))}">
      <button class="primary" data-act="copy">${t("Copier")}</button>
    </div>
    <button data-act="share" hidden>${t("Partager…")}</button>
    <button class="link" data-act="close">${t("Fermer")}</button>`;
  document.body.append(dlg);
  dlg.addEventListener("close", () => dlg.remove());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  dlg.querySelector('[data-act="close"]').addEventListener("click", () => dlg.close());
  dlg.querySelector('[data-act="copy"]').addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      dlg.querySelector("#personal-url").select();
      document.execCommand("copy");
    }
    toast(t("Lien personnel copié"));
  });
  const native = dlg.querySelector('[data-act="share"]');
  if (navigator.share) {
    native.hidden = false;
    native.addEventListener("click", () => navigator.share({ title: space.data.event.title, url }).catch(() => {}));
  }
  dlg.showModal();
}

// "Ajouter au calendrier": the phone's calendar (an .ics file) or Google Calendar.
// The .ics comes from the server as a real text/calendar page, which is what phones handle
// best (iOS shows its "add to calendar" sheet). A link can't send the guest token, so the app
// first asks for a short-lived download ticket and then sends the browser to the file.
function calendarDialog(eventId, token) {
  const { event } = space.data;
  const google = googleCalendarUrl(eventId, event);
  const dlg = document.createElement("dialog");
  dlg.className = "card guest-menu calendar-dialog";
  dlg.innerHTML = `
    <h2>${icon("calendar")} ${t("Ajouter au calendrier")}</h2>
    <p class="small"><strong>${esc(event.title)}</strong><br>${esc(formatWhen(event.date, event.time))}</p>
    <button class="primary" data-act="ics">${icon("download")} ${t("Calendrier du téléphone")}</button>
    <p class="muted small calendar-hint">${t("Apple, Outlook, Samsung… : ouvre ou télécharge un fichier .ics.")}</p>
    ${google ? `<a class="btn" data-act="google" target="_blank" rel="noopener" href="${esc(google)}">${t("Google Agenda")}</a>` : ""}
    ${event.time ? `<p class="muted small calendar-hint">${t("L'heure de fin n'est pas connue : {n} heures sont prévues, à ajuster dans votre calendrier.", { n: CALENDAR_HOURS })}</p>` : ""}
    <button class="link" data-act="close">${t("Fermer")}</button>`;
  document.body.append(dlg);
  dlg.addEventListener("close", () => dlg.remove());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  dlg.querySelector('[data-act="close"]').addEventListener("click", () => dlg.close());
  dlg.querySelector('[data-act="google"]')?.addEventListener("click", () => dlg.close());
  const ics = dlg.querySelector('[data-act="ics"]');
  ics.addEventListener("click", async () => {
    ics.disabled = true;
    try {
      const { url } = await api(`/parties/${eventId}/calendar`, { method: "POST", token });
      dlg.close();
      location.assign(url); // a calendar file, not a page: the app stays open
    } catch (err) {
      ics.disabled = false;
      toast(err.message);
    }
  });
  dlg.showModal();
}

// Host menu for one guest: make/unmake co-host, merge a duplicate into someone, or remove.
function guestMenu(eventId, guests, g, token) {
  if (!g) return;
  const others = guests.filter((o) => o.id !== g.id);
  const dlg = document.createElement("dialog");
  dlg.className = "card guest-menu";
  dlg.innerHTML = `
    <h2>${avatar(g.name, "sm")} ${esc(g.name)}</h2>
    ${g.isOwner ? `<p class="muted small">${icon("crown")} ${t("{name} a créé l'événement : il reste hôte et ne peut pas être retiré.", { name: esc(g.name) })}</p>` : ""}
    ${g.isOwner ? "" : `<button data-act="host">${g.isHost ? t("Retirer des hôtes") : `${icon("crown")} ${t("Faire co-hôte")}`}</button>
    <h3>${t("Doublon ?")}</h3>
    <p class="muted small">${t("Si {name} est la même personne qu'un autre invité, fusionnez : ses commentaires, réactions, chansons, photos et sa réponse passent sur l'autre, et son lien continue de marcher.", { name: esc(g.name) })}</p>
    <div class="merge-row">
      <select id="merge-into" aria-label="${esc(t("Fusionner avec"))}">
        <option value="">${t("Fusionner avec…")}</option>
        ${others.map((o) => `<option value="${esc(o.id)}" ${o.name.trim().toLowerCase() === g.name.trim().toLowerCase() ? "selected" : ""}>${esc(o.name)}${o.isHost ? t(" (hôte)") : ""}</option>`).join("")}
      </select>
      <button class="primary" data-act="merge">${t("Fusionner")}</button>
    </div>
    <button class="link remove-guest" data-act="remove">${icon("trash")} ${t("Retirer {name} de l'événement", { name: esc(g.name) })}</button>
`}
    <button class="link" data-act="close">${g.isOwner ? t("Fermer") : t("Annuler")}</button>`;
  document.body.append(dlg);
  dlg.addEventListener("close", () => dlg.remove());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  const run = (btn, fn) => withBusy(btn, async () => {
    try {
      const msg = await fn();
      dlg.close();
      if (msg) toast(msg);
    } catch (err) {
      toast(err.message);
    }
  });
  const path = `/parties/${eventId}/guests/${encodeURIComponent(g.id)}`;
  dlg.querySelector('[data-act="close"]').addEventListener("click", () => dlg.close());
  if (g.isOwner) return dlg.showModal();
  dlg.querySelector('[data-act="host"]').addEventListener("click", (e) => {
    const makeHost = !g.isHost;
    if (!confirm(makeHost ? t("Faire de {name} un co-hôte ? Il pourra modifier l'événement, les couleurs et la playlist.", { name: g.name }) : t("Retirer {name} des hôtes ?", { name: g.name }))) return;
    run(e.currentTarget, async () => {
      renderSpace(eventId, await api(`${path}/host`, { method: "PUT", body: { isHost: makeHost }, token }));
      return makeHost ? t("{name} est co-hôte", { name: g.name }) : t("{name} n'est plus hôte", { name: g.name });
    });
  });
  dlg.querySelector('[data-act="merge"]').addEventListener("click", (e) => {
    const into = others.find((o) => o.id === dlg.querySelector("#merge-into").value);
    if (!into) return toast(t("Choisissez avec qui fusionner"));
    if (!confirm(t("Fusionner {name} dans {into} ? {name} disparaît de la liste.", { name: g.name, into: into.name }))) return;
    run(e.currentTarget, async () => {
      renderSpace(eventId, await api(`${path}?into=${encodeURIComponent(into.id)}`, { method: "DELETE", token }));
      return t("{name} fusionné avec {into}", { name: g.name, into: into.name });
    });
  });
  dlg.querySelector('[data-act="remove"]').addEventListener("click", (e) => {
    if (!confirm(t("Retirer {name} ? Ses commentaires, réactions, chansons et photos ajoutées seront supprimés. Il ne pourra plus rejoindre depuis le même navigateur.", { name: g.name }))) return;
    run(e.currentTarget, async () => {
      renderSpace(eventId, await api(path, { method: "DELETE", token }));
      return t("{name} a été retiré", { name: g.name });
    });
  });
  dlg.showModal();
}

function musicSection(event, me, spotify = {}) {
  const host = me.isHost;
  const hostControls = !host
    ? ""
    : spotify.connected
      ? `<p class="muted small">${t("Connecté à Spotify ({account})", { account: esc(spotify.accountName) })} · <button class="link small" id="spotify-disconnect">${t("Déconnecter")}</button></p>`
      : spotify.enabled
        ? `<div class="connect-box"><p class="small">${t("Connectez votre compte Spotify pour que les invités ajoutent des chansons directement ici, même sans Spotify.")}</p>
             <button class="spotify-btn" id="spotify-connect">${t("Connecter Spotify")}</button></div>`
        : `<p class="muted small">${icon("info")} ${t("Ajout de chansons depuis l'appli : les clés Spotify ne sont pas encore configurées sur le serveur (visible par l'hôte seulement).")}</p>`;

  if (!event.playlist_url && !spotify.connected) {
    if (!host) return "";
    return `<section data-card="music" class="card stack"><h2>${icon("music")} ${t("Playlist")}</h2>
        ${
          spotify.enabled
            ? hostControls + `<p class="muted small center">${t("ou")} <button class="link small" id="add-playlist">${t("collez le lien d'une playlist")}</button></p>`
            : `<p class="muted small">${t("Ajoutez une playlist Spotify pour que les invités puissent l'écouter et y ajouter leurs chansons.")}</p>
               <button id="add-playlist">${t("Ajouter une playlist")}</button>${hostControls}`
        }</section>`;
  }

  const embed = spotifyEmbed(event.playlist_url);
  const songs = spotify.songs || [];
  return `<section data-card="music" class="card music">
      <h2>${icon("music")} ${t("Playlist")}</h2>
      ${event.playlist_note ? `<p class="playlist-note">${esc(event.playlist_note)}</p>` : ""}
      ${
        spotify.connected
          ? `<form id="song-search" class="song-search" role="search" autocomplete="off">
               <input name="q" type="search" maxlength="100" placeholder="${esc(t("Ajouter une chanson : titre ou artiste"))}" enterkeyhint="search">
             </form>
             <ul class="tracks" id="song-results"></ul>`
          : ""
      }
      ${
        embed
          ? `<iframe class="spotify" id="spotify-embed" src="${esc(embed)}" height="352" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="${esc(t("Playlist Spotify"))}"></iframe>`
          : ""
      }
      ${event.playlist_url ? `<a class="btn spotify-btn" href="${esc(event.playlist_url)}" target="_blank" rel="noopener">${musicLabel(event.playlist_url)}</a>` : ""}
      <div data-live="songs">${
        songs.length
          ? `<h3>${t("Ajoutées par les invités")} <span class="count">${songs.length}</span></h3>
             <ul class="tracks added-songs">${songs
               .map((song) =>
                 trackItem(
                   song,
                   t("par {name}", { name: esc(song.addedBy) }),
                   // Who may remove a song: the guest who added it, or a host (the server checks again).
                   host || song.guestId === me.id
                     ? `<button type="button" class="song-del" data-song-del="${esc(song.id)}" aria-label="${esc(t("Retirer « {title} » de la playlist", { title: song.title }))}" title="${esc(t("Retirer"))}">${icon("trash")}</button>`
                     : "",
                 ),
               )
               .join("")}</ul>`
          : ""
      }</div>
      ${hostControls}
    </section>`;
}

function trackItem(t, right, after = "") {
  return `<li>
      ${t.image ? `<img src="${esc(t.image)}" alt="" width="40" height="40" loading="lazy">` : `<span class="cover">${icon("music")}</span>`}
      <span class="track-text"><strong>${esc(t.title)}</strong><span class="muted small">${esc(t.artists)}</span></span>
      <span class="track-side">${right}</span>${after}
    </li>`;
}

// French text, shown through t().
const SPOTIFY_RESULTS = {
  connected: "Spotify est connecté. Les invités peuvent ajouter des chansons.",
  cancelled: "Connexion Spotify annulée.",
  not_owner: "Ce compte Spotify ne peut pas modifier la playlist de l'événement. Connectez le compte propriétaire, ou retirez le lien pour en créer une nouvelle.",
  not_allowed: "Ce compte Spotify n'est pas autorisé par l'appli Spotify (User Management).",
  error: "La connexion à Spotify a échoué, réessayez.",
  expired: "La connexion à Spotify a expiré, réessayez.",
};

// Shows the outcome of the Spotify OAuth redirect (?spotify=…) once, then cleans the URL.
function spotifyRedirectNotice() {
  const params = new URLSearchParams(location.search);
  const result = params.get("spotify");
  if (!result) return;
  history.replaceState(null, "", location.pathname);
  setTimeout(() => toast(t(SPOTIFY_RESULTS[result] || SPOTIFY_RESULTS.error), 6000), 300);
}

function setupMusic(eventId, data, token) {
  const { spotify = {} } = data;
  document.getElementById("add-playlist")?.addEventListener("click", () => renderEdit(eventId, data));

  document.getElementById("spotify-connect")?.addEventListener("click", (ev) =>
    withBusy(ev.currentTarget, async () => {
      const { url } = await api(`/parties/${eventId}/spotify/connect`, { method: "POST", token });
      location.href = url;
    }),
  );
  document.getElementById("spotify-disconnect")?.addEventListener("click", async () => {
    if (!confirm(t("Déconnecter Spotify ? Les invités ne pourront plus ajouter de chansons depuis l'appli."))) return;
    try {
      renderSpace(eventId, await api(`/parties/${eventId}/spotify`, { method: "DELETE", token }));
    } catch (err) {
      toast(err.message);
    }
  });

  const form = document.getElementById("song-search");
  if (!form) return;
  const input = form.querySelector("input");
  const results = document.getElementById("song-results");
  // Read at search time: live updates can bring in songs others just added.
  const isAdded = (id) => ((space?.eventId === eventId ? space.data : data).spotify?.songs || []).some((t) => t.trackId === id);
  let timer;
  let seq = 0;

  const search = async () => {
    const q = input.value.trim();
    const mine = ++seq;
    if (q.length < 2) {
      results.innerHTML = "";
      return;
    }
    try {
      const { tracks } = await api(`/parties/${eventId}/spotify/search?q=${encodeURIComponent(q)}`, { token });
      if (mine !== seq) return; // a newer search is on its way
      results.innerHTML = tracks.length
        ? tracks
            .map((track) =>
              trackItem(
                track,
                isAdded(track.trackId)
                  ? `<span class="muted small">${t("Déjà ajoutée")}</span>`
                  : `<button class="add-song" data-track="${esc(track.trackId)}">${t("Ajouter")}</button>`,
              ),
            )
            .join("")
        : `<li class="empty muted small">${t("Aucun résultat")}</li>`;
    } catch (err) {
      if (mine === seq) toast(err.message);
    }
  };
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(search, 350);
  });
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    clearTimeout(timer);
    search();
  });

  results.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-track]");
    if (!btn) return;
    withBusy(btn, async () => {
      await api(`/parties/${eventId}/spotify/songs`, { method: "POST", body: { trackId: btn.dataset.track }, token });
      toast(t("Ajoutée à la playlist"));
      // Re-fetch so the song list (and the embedded player) show the new song.
      renderSpace(eventId, await api(`/parties/${eventId}`, { token }));
    });
  });
}

// The list of songs added through the app (live block "songs": bound again after each swap).
// The trash button takes a song out of the playlist: shown to the guest who added it and to hosts.
function setupSongs(eventId, token, el) {
  el.addEventListener("click", async (ev) => {
    const btn = ev.target.closest("[data-song-del]");
    if (!btn || btn.disabled) return;
    const id = btn.dataset.songDel;
    const song = (space?.data?.spotify?.songs || []).find((x) => x.id === id);
    if (!confirm(t("Retirer « {title} » de la playlist ?", { title: song?.title || "" }))) return;
    btn.disabled = true;
    let failed = null;
    try {
      await api(`/parties/${eventId}/spotify/songs/${encodeURIComponent(id)}`, { method: "DELETE", token });
      toast(t("Retirée de la playlist"));
    } catch (err) {
      failed = err;
      toast(err.message);
    }
    btn.disabled = false;
    // Re-fetch so the song list (and the embedded player) show the playlist without the song.
    // After a refusal too when the song is gone (404) or Spotify was disconnected (409).
    if (failed && ![404, 409].includes(failed.status)) return;
    try {
      const fresh = await api(`/parties/${eventId}`, { token });
      if (space?.eventId === eventId && liveOnScreen()) renderSpace(eventId, fresh);
    } catch {
      // the next poll shows it
    }
  });
}

// ---------- "Qui apporte quoi ?": the shared list of things to bring ----------
// Anyone inside the event adds an item and anyone takes a free one ("Je m'en occupe").
// The title, the count and the list are a live block that follows the 8-second poll. The add
// field sits outside of it, in the card itself, so the list keeps moving while someone types
// and the field is never replaced under their fingers.
// What may be done is decided here from the ids (the server checks again): release = my own
// claim or a host; delete = a host, or the person who added it while nobody else has it.

const ITEM_MAX = 80; // LIMITS.item in src/index.ts
let itemDraft = ""; // what is typed in the add field, so a redraw of the whole page doesn't lose it
let itemDraftEvent = null;
let itemEdits = 0; // goes up with each change of mine, so an older poll answer isn't shown over it

function itemsSection(data) {
  const { me } = data;
  const items = data.items || [];
  const taken = items.filter((i) => i.claimedBy).length;
  const row = (i) => {
    const mine = i.claimedBy?.id === me.id;
    const canRelease = i.claimedBy && (mine || me.isHost);
    const canDelete = me.isHost || (i.addedBy?.id === me.id && (!i.claimedBy || mine));
    return `<li class="item ${i.claimedBy ? "taken" : ""} ${mine ? "mine" : ""}">
        <span class="item-main">
          <span class="item-text">${esc(i.text)}</span>
          ${i.claimedBy ? `<span class="item-who">${avatar(i.claimedBy.name, "sm")}<span class="item-name">${esc(i.claimedBy.name)}</span>${mine ? `<span class="badge you">${t("vous")}</span>` : ""}</span>` : ""}
        </span>
        <span class="item-actions">
          ${i.claimedBy ? "" : `<button type="button" class="item-claim" data-item-claim="${esc(i.id)}">${t("Je m'en occupe")}</button>`}
          ${canRelease ? `<button type="button" class="item-release" data-item-release="${esc(i.id)}">${t("Libérer")}</button>` : ""}
          ${canDelete ? `<button type="button" class="item-del" data-item-del="${esc(i.id)}" aria-label="${esc(t("Supprimer « {text} »", { text: i.text }))}" title="${esc(t("Supprimer"))}">${icon("trash")}</button>` : ""}
        </span>
      </li>`;
  };
  return `
    <section data-card="items" class="card items-card">
      <div data-live="items" class="items-live">
        <h2>${icon("list")} ${t("Qui apporte quoi ?")}${items.length ? ` <span class="count">${items.length}</span>` : ""}</h2>
        ${
          items.length
            ? `<p class="muted small items-count">${t("{taken} sur {total} pris", { taken, total: items.length })}</p>
               <ul class="items">${items.map(row).join("")}</ul>`
            : me.isHost
              ? `<p class="items-empty">${t("Listez ce qu'il faut apporter (chips, glaçons, dessert…) : chaque invité choisit ce dont il s'occupe.")}</p>`
              : `<p class="muted small items-empty">${t("Rien dans la liste pour l'instant. Proposez quelque chose à apporter !")}</p>`
        }
      </div>
      <form class="item-add" id="item-add" autocomplete="off">
        <input type="text" name="text" maxlength="${ITEM_MAX}" enterkeyhint="done" aria-label="${esc(t("Chose à apporter"))}" placeholder="${esc(t("Chips, glaçons, dessert…"))}">
        <button class="primary" type="submit">${t("Ajouter")}</button>
      </form>
    </section>`;
}

// Sends one change of the list, then shows the list the server answers with. When the server
// says no (someone was faster, the item is gone…), says why and shows the list as it is now.
// Returns true when the change went through.
async function sendItem(eventId, token, button, path, options) {
  if (button.disabled) return false;
  button.disabled = true;
  itemEdits++;
  let items;
  let answer = null;
  let done = false;
  try {
    answer = await api(`/parties/${eventId}/items${path}`, { ...options, token });
    ({ items } = answer);
    done = true;
  } catch (err) {
    toast(err.message);
    if ([403, 404, 409].includes(err.status)) items = await api(`/parties/${eventId}`, { token }).then((d) => d.items, () => null);
  }
  itemEdits++;
  button.disabled = false;
  if (items && space?.eventId === eventId && liveOnScreen()) {
    patchSpace({ ...space.data, items }, "items"); // forced: they just acted here
    keepRev(eventId, answer);
  }
  return done;
}

// The buttons of the list (live block: bound again after each swap).
function setupItems(eventId, token, el) {
  el.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-item-claim], [data-item-release], [data-item-del]");
    if (!btn) return;
    const { itemClaim, itemRelease, itemDel } = btn.dataset;
    const id = encodeURIComponent(itemClaim || itemRelease || itemDel);
    if (itemDel) {
      const item = (space.data.items || []).find((i) => i.id === itemDel);
      if (!confirm(t("Supprimer « {text} » de la liste ?", { text: item?.text ?? "" }))) return;
      return sendItem(eventId, token, btn, `/${id}`, { method: "DELETE" });
    }
    sendItem(eventId, token, btn, `/${id}/claim`, { method: "PUT", body: { claimed: !!itemClaim } });
  });
}

// The add field (part of the page frame: bound once per draw of the page).
function setupItemAdd(eventId, token) {
  const form = document.getElementById("item-add");
  if (!form) return;
  const input = form.querySelector("input");
  if (itemDraftEvent !== eventId) itemDraft = ""; // another event's page
  itemDraftEvent = eventId;
  input.value = itemDraft;
  input.addEventListener("input", () => (itemDraft = input.value));
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const typed = input.value;
    const text = typed.trim();
    if (!text) return input.focus();
    const added = await sendItem(eventId, token, form.querySelector("button"), "", { method: "POST", body: { text } });
    // Ready for the next thing, unless they already typed on.
    if (added && input.value === typed) input.value = itemDraft = "";
  });
}

// ---------- photo album ----------
// Guests add party photos here, separate from the comments. Each photo is shrunk in the
// browser (about 1600px JPEG, which also strips EXIF/GPS data) plus a small thumbnail for
// the grid, then sent one by one. Tapping a photo opens a full-screen viewer.

const photoUrl = (eventId, id, extra = "") => `/api/parties/${eventId}/photos/${encodeURIComponent(id)}${extra}`;

function photosSection(eventId, event, me, album) {
  if (!album?.enabled) {
    return me.isHost
      ? `<section data-card="photos" class="card"><h2>${icon("camera")} ${t("Photos")}</h2>
           <p class="muted small">${icon("info")} ${t("L'album photo n'est pas encore activé sur le serveur (visible par l'hôte seulement).")}</p></section>`
      : "";
  }
  const photos = album.photos || [];
  const day = formatWhen(event.date).replace(/ \d{4}$/, "");
  return `<section data-card="photos" class="card photos">
      <h2>${icon("camera")} ${t("Photos")} ${photos.length ? `<span class="count">${photos.length}</span>` : ""}</h2>
      ${
        album.canUpload
          ? `<div class="photo-add">
               <button class="primary" id="photo-add">${icon("camera")} ${t("Ajouter des photos")}</button>
               <input type="file" accept="image/*" multiple id="photo-file" hidden>
               <span class="muted small" id="photo-progress" aria-live="polite"></span>
             </div>`
          : `<p class="muted small">${icon("lock")} ${t("L'album ouvre le jour de la fête ({day}). Revenez avec vos plus belles photos !", { day: esc(day) })}</p>`
      }
      ${
        photos.length
          ? `<div class="photo-grid">${photos
              .map(
                (p) =>
                  `<button class="photo-thumb" data-photo="${esc(p.id)}" aria-label="${esc(t("Photo de {name}", { name: p.name }))}"><img src="${esc(photoUrl(eventId, p.id, "?thumb=1"))}" alt="" loading="lazy"></button>`,
              )
              .join("")}</div>`
          : album.canUpload
            ? `<p class="muted small">${t("Pas encore de photos. Soyez le premier ou la première ! Elles restent ici, à part des commentaires.")}</p>`
            : ""
      }
      ${
        me.isHost
          ? `<label class="photo-setting small"><input type="checkbox" id="photo-party-day" ${album.partyDayOnly ? "checked" : ""}>
               ${t("Ouvrir l'album aux invités seulement le jour de la fête")}</label>`
          : ""
      }
    </section>`;
}

// Draws the image at most `max` px on its longest side and encodes it as JPEG under `maxBytes`.
async function encodeJpeg(bitmap, max, maxBytes) {
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; // transparent PNGs get a white background instead of black
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.85, 0.72, 0.6, 0.5]) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= maxBytes) return { blob, width: canvas.width, height: canvas.height };
  }
  throw new Error("trop lourde");
}

async function shrinkPhoto(file) {
  const bitmap = await createImageBitmap(file); // follows the EXIF rotation
  try {
    const photo = await encodeJpeg(bitmap, 1600, 1_900_000);
    const thumb = await encodeJpeg(bitmap, 480, 280_000);
    return { photo: photo.blob, thumb: thumb.blob, width: photo.width, height: photo.height };
  } finally {
    bitmap.close?.();
  }
}

async function uploadPhoto(eventId, token, file) {
  const shrunk = await shrinkPhoto(file);
  const form = new FormData();
  form.append("photo", shrunk.photo, "photo.jpg");
  form.append("thumb", shrunk.thumb, "thumb.jpg");
  form.append("width", String(shrunk.width));
  form.append("height", String(shrunk.height));
  let res;
  try {
    res = await fetch(`/api/parties/${eventId}/photos`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "X-Lang": LANG }, body: form });
  } catch {
    throw new Error(t("Impossible de joindre le serveur. Vérifiez votre connexion."));
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || t("Erreur ({status})", { status: res.status }));
    err.status = res.status;
    throw err;
  }
  return data;
}

function setupPhotos(eventId, token) {
  const el = app.querySelector('[data-live="photos"]');
  if (!el) return;
  for (const btn of el.querySelectorAll("[data-photo]")) {
    btn.addEventListener("click", () => openPhotoViewer(eventId, token, btn.dataset.photo));
  }

  el.querySelector("#photo-party-day")?.addEventListener("change", async (ev) => {
    const box = ev.currentTarget;
    box.disabled = true;
    try {
      const next = await api(`/parties/${eventId}/photos-settings`, { method: "PUT", body: { partyDayOnly: box.checked }, token });
      toast(box.checked ? t("L'album ouvrira le jour de la fête") : t("L'album est ouvert à tous"));
      box.disabled = false;
      patchSpace(next);
    } catch (err) {
      box.checked = !box.checked;
      box.disabled = false;
      toast(err.message);
    }
  });

  const add = el.querySelector("#photo-add");
  const input = el.querySelector("#photo-file");
  if (!add || !input) return;
  add.addEventListener("click", () => input.click());
  input.addEventListener("change", async () => {
    const files = [...input.files].slice(0, 30);
    input.value = "";
    if (!files.length) return;
    const progress = el.querySelector("#photo-progress");
    add.disabled = true; // also keeps live updates from swapping this block mid-upload
    let sent = 0;
    const failed = [];
    for (const [i, file] of files.entries()) {
      progress.textContent = t("Envoi {i}/{total}…", { i: i + 1, total: files.length });
      try {
        await uploadPhoto(eventId, token, file);
        sent++;
      } catch (err) {
        // Stop on errors that will repeat (album closed or full, too many photos…).
        if ([403, 409, 429, 503].includes(err.status)) {
          failed.push(err.message);
          break;
        }
        failed.push(err.message === "trop lourde" || err instanceof DOMException || !err.status ? t("{file} : format non pris en charge", { file: file.name }) : err.message);
      }
    }
    progress.textContent = "";
    add.disabled = false;
    if (sent) toast(tn(sent, "{n} photo ajoutée", "{n} photos ajoutées"));
    if (failed.length) toast(failed[0] + (failed.length > 1 ? tn(failed.length - 1, " (+{n} autre)", " (+{n} autres)") : ""), 5000);
    if (!sent) return;
    try {
      patchSpace(await api(`/parties/${eventId}`, { token }));
    } catch {}
  });
}

// Full-screen viewer: swipe or arrows to move, with who posted it, download and delete.
function openPhotoViewer(eventId, token, photoId) {
  let photos = (space?.eventId === eventId ? space.data.photos?.photos : null) || [];
  let index = photos.findIndex((p) => p.id === photoId);
  if (index < 0) return;
  const dlg = document.createElement("dialog");
  dlg.className = "photo-viewer";
  dlg.innerHTML = `
    <div class="pv-top">
      <span class="pv-who" id="pv-who"></span>
      <span class="pv-count muted" id="pv-count"></span>
      <button class="pv-btn" data-act="close" aria-label="${esc(t("Fermer"))}">${icon("x")}</button>
    </div>
    <div class="pv-stage">
      <button class="pv-btn pv-nav" data-act="prev" aria-label="${esc(t("Photo précédente"))}">‹</button>
      <img id="pv-img" alt="">
      <button class="pv-btn pv-nav" data-act="next" aria-label="${esc(t("Photo suivante"))}">›</button>
    </div>
    <div class="pv-bottom">
      <a class="pv-btn" id="pv-download" download>${icon("download")} ${t("Enregistrer")}</a>
      <button class="pv-btn" data-act="delete" id="pv-delete">${icon("trash")} ${t("Supprimer")}</button>
    </div>`;
  document.body.append(dlg);
  const img = dlg.querySelector("#pv-img");
  const show = () => {
    const p = photos[index];
    const me = space.data.me;
    img.src = photoUrl(eventId, p.id);
    img.style.aspectRatio = `${p.width} / ${p.height}`;
    dlg.querySelector("#pv-who").innerHTML = `${avatar(p.name, "sm")} <span><strong>${esc(p.name)}</strong> · ${esc(formatAgo(p.createdAt))}</span>`;
    dlg.querySelector("#pv-count").textContent = photos.length > 1 ? `${index + 1}/${photos.length}` : "";
    dlg.querySelector("#pv-download").href = photoUrl(eventId, p.id, "?download=1");
    dlg.querySelector("#pv-delete").hidden = !(p.guestId === me.id || me.isHost);
    for (const nav of dlg.querySelectorAll(".pv-nav")) nav.hidden = photos.length < 2;
    // Load the neighbours so swiping feels instant.
    for (const n of [index + 1, index - 1]) if (photos[n]) new Image().src = photoUrl(eventId, photos[n].id);
  };
  const go = (step) => {
    if (photos.length < 2) return;
    index = (index + step + photos.length) % photos.length;
    show();
  };
  dlg.addEventListener("close", () => dlg.remove());
  dlg.addEventListener("click", (e) => {
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "close" || e.target.classList.contains("pv-stage")) dlg.close();
    if (act === "prev") go(-1);
    if (act === "next") go(1);
    if (act === "delete") {
      const p = photos[index];
      if (!confirm(p.guestId === space.data.me.id ? t("Supprimer votre photo ?") : t("Supprimer la photo de {name} ?", { name: p.name }))) return;
      withBusy(e.target.closest("button"), async () => {
        await api(`/parties/${eventId}/photos/${encodeURIComponent(p.id)}`, { method: "DELETE", token });
        toast(t("Photo supprimée"));
        photos = photos.filter((x) => x.id !== p.id);
        try {
          patchSpace(await api(`/parties/${eventId}`, { token }));
        } catch {}
        if (!photos.length) return dlg.close();
        index = Math.min(index, photos.length - 1);
        show();
      });
    }
  });
  dlg.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") go(-1);
    if (e.key === "ArrowRight") go(1);
  });
  let touchX = null;
  img.addEventListener("touchstart", (e) => (touchX = e.touches[0].clientX), { passive: true });
  img.addEventListener("touchend", (e) => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    touchX = null;
    if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
  });
  show();
  dlg.showModal();
}

// ---------- live updates ----------
// While an event page is open we re-fetch it every few seconds (and as soon as the tab
// comes back), then only swap the blocks that changed: comments, RSVPs, guests, songs…
// Polling keeps it simple: nothing needs a socket to stay open.
//
// Most polls are tiny. The full event carries a revision (`data.rev`) that the server moves on
// after every write; the poll sends it back (`?rev=`) and, while nothing changed, gets
// {unchanged: true} instead of the whole event. `space.data.rev` is the revision of what is on
// screen: it comes with the data that was actually shown, so anything that was fetched but not
// shown (see the guards in liveTick) leaves it alone, and no revision (null) means "fetch
// everything". As a safety net the whole event is fetched anyway every LIVE_FULL_EVERY, and
// as soon as the tab comes back or the connection returns.

const LIVE_EVERY = 8000;
const LIVE_FULL_EVERY = 60000;
let space = null; // the event page on screen: { eventId, data, token, parts, comments, list }
let liveTimer = null;
let liveBusy = false;
let liveFullAt = 0; // when the whole event was last fetched
let liveFullDue = false; // the next poll must fetch everything

// "123.20300601.111" then "124.20300601.111": exactly one write between the two.
function revFollows(before, after) {
  if (!before || !after) return false;
  const cut = (rev) => [Number(rev.slice(0, rev.indexOf("."))), rev.slice(rev.indexOf("."))];
  const [a, restA] = cut(String(before));
  const [b, restB] = cut(String(after));
  return restA === restB && b === a + 1;
}

// Called by api() around each change sent for the event on screen. The server answers a write
// with the event's new revision (`X-Event-Rev`). When it is the one right after ours, our own
// change is the only thing that happened, so what the server answered is up to date: the
// answer gets that revision (`answer.rev`), and the code that shows the answer keeps it
// (the whole event: with the data; a part of it: keepRev). In every other case (someone else
// changed something too, the request failed, the answer isn't shown) the page is left without
// a revision and the next poll fetches everything, as before.
function trackWrite(method, path) {
  if (method === "GET" || !space?.data) return null;
  const { eventId } = space;
  const prefix = `/parties/${eventId}`;
  if (path !== prefix && !path.startsWith(`${prefix}/`) && !path.startsWith(`${prefix}?`)) return null;
  const before = space.data.rev;
  return (res, answer) => {
    if (space?.eventId !== eventId || !space.data) return;
    const after = res?.ok ? res.headers.get("X-Event-Rev") : null;
    const next = space.data.rev === before && revFollows(before, after) ? after : null;
    space.data.rev = null;
    if (res?.ok && answer && typeof answer === "object") answer.rev = next;
  };
}

// The part of the event a write answered with (comments, items…) is now on screen.
function keepRev(eventId, answer) {
  if (answer?.rev && space?.eventId === eventId && space.data) space.data.rev = answer.rev;
}

function stopLiveUpdates() {
  clearInterval(liveTimer);
  liveTimer = null;
}

function startLiveUpdates() {
  stopLiveUpdates();
  liveTimer = setInterval(liveTick, LIVE_EVERY);
}

const liveOnScreen = () => space && document.body.contains(space.list);

async function liveTick(full) {
  if (full === true) liveFullDue = true;
  if (!liveOnScreen() || document.hidden || liveBusy) return;
  liveBusy = true;
  const { eventId, token } = space;
  const changes = rsvp.changes;
  const edits = itemEdits;
  const rev = liveFullDue || Date.now() - liveFullAt >= LIVE_FULL_EVERY ? null : space.data.rev;
  try {
    const data = await api(`/parties/${eventId}${rev ? `?rev=${encodeURIComponent(rev)}` : ""}`, { token });
    if (!rev || !data.unchanged) {
      liveFullAt = Date.now();
      liveFullDue = false;
    }
    if (!liveOnScreen() || space.eventId !== eventId) return;
    // My answer changed while this was loading: these data may not have it yet.
    if (rsvp.pending || changes !== rsvp.changes) return;
    if (edits !== itemEdits) return; // same for the list of things to bring
    if (data.unchanged) {
      // Nothing new on the server. Still redraw from what we have: some of it follows the
      // clock ("il y a 5 min", party over), and a block that was in use at the last update
      // (see patchSpace) gets its turn now.
      space.comments.refresh();
      patchSpace(space.data);
      return;
    }
    if (data.preview) return renderEvent(eventId); // we were removed from the guest list
    space.comments.update(data, data.guests || []);
    patchSpace(data);
  } catch (err) {
    // Event deleted by the host: say so. Otherwise (offline…) try again next tick.
    if (err.status === 404) renderEvent(eventId);
  } finally {
    liveBusy = false;
  }
}

// (Nothing is fetched while the tab is hidden: see the first line of liveTick.)
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) liveTick(true);
});
window.addEventListener("online", () => liveTick(true));

// The HTML of each live block, with nested live blocks left out, plus the HTML of the
// rest of the page ("frame"). Comparing these strings tells us exactly what changed.
function liveParts(html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  const parts = new Map();
  for (const el of tpl.content.querySelectorAll("[data-live]")) {
    const own = el.cloneNode(true);
    for (const inner of own.querySelectorAll("[data-live]")) inner.replaceWith(`[${inner.dataset.live}]`);
    parts.set(el.dataset.live, { el, html: own.outerHTML });
  }
  const frame = tpl.content.cloneNode(true);
  for (const el of frame.querySelectorAll("[data-live]")) el.replaceWith(`[${el.dataset.live}]`);
  const div = document.createElement("div");
  div.append(frame);
  parts.set("", { html: div.innerHTML });
  return parts;
}

// Someone is in the middle of something here: don't pull the rug.
function inUse(el) {
  const a = document.activeElement;
  // (Not the read-only share link: nothing is typed there, and it keeps the focus after "Copier".)
  if (a && a !== document.body && el.contains(a) && a.matches("input:not([readonly]), textarea, select, [contenteditable]")) return true;
  // A request on its way (data-off: a button that is simply unavailable, like "-" at zero).
  if ([...el.querySelectorAll("button:not([data-off])")].some((b) => b.disabled)) return true;
  const search = el.querySelector("#song-search input");
  return !!(search && search.value.trim());
}

// The host has the color picker or a card's style sheet open, with an unsaved preview.
function previewing() {
  return ["color-picker", "card-style"].some((id) => document.getElementById(id)?.hidden === false);
}

// `force`: a block the person just changed themselves, swapped even while in use.
function patchSpace(data, force) {
  const { eventId } = space;
  const identity = getIdentity(eventId);
  if (!identity) return;
  const html = spaceHtml(eventId, data, identity);
  const next = liveParts(html);
  const prev = space.parts;
  if (next.get("").html === prev.get("").html && [...next.keys()].join() === [...prev.keys()].join()) {
    // Same page layout: swap only the blocks that changed.
    space.data = data;
    setBackground(eventId, data.event.background_version);
    if (!previewing()) applyColor(data.event.color);
    for (const [key, part] of next) {
      if (!key || part.html === prev.get(key).html) continue;
      const old = app.querySelector(`[data-live="${key}"]`);
      if (!old) continue;
      if (key !== force && inUse(old)) {
        part.html = prev.get(key).html; // try again next tick
        continue;
      }
      const fresh = part.el.cloneNode(true);
      // Keep nested blocks that didn't change (e.g. the Spotify player while only the song list moved).
      for (const inner of fresh.querySelectorAll("[data-live]")) {
        const k = inner.dataset.live;
        if (next.get(k).html === prev.get(k).html) {
          const keep = old.querySelector(`[data-live="${k}"]`);
          if (keep) inner.replaceWith(keep);
        }
      }
      old.replaceWith(fresh);
      bindLive(key);
    }
    addCardButtons();
    space.parts = next;
    return;
  }
  // The layout itself changed (made co-host, new address, new colors…): redraw the page,
  // unless a menu or the color picker is open, then wait for the next tick.
  if (document.querySelector("dialog[open]") || previewing()) return;
  const y = window.scrollY;
  renderSpace(eventId, data);
  window.scrollTo(0, y);
}

// What is typed in the comment box (and what it answers), so a redraw can put it back.
function captureDraft() {
  const textarea = plainEditor(document.querySelector("#comment-form .comment-input"));
  if (!textarea || !space?.comments) return null;
  return {
    value: textarea.value,
    start: textarea.selectionStart,
    end: textarea.selectionEnd,
    focused: document.activeElement === textarea,
    replyTo: space.comments.replyTo(),
    editing: space.comments.editing(),
    listScroll: space.list?.scrollTop ?? null,
  };
}

function restoreDraft(draft) {
  const textarea = plainEditor(document.querySelector("#comment-form .comment-input"));
  if (!textarea) return;
  if (draft.editing) space.comments.setEdit(draft.editing);
  textarea.value = draft.value;
  if (draft.replyTo) space.comments.setReply(draft.replyTo);
  if (draft.focused) {
    textarea.focus({ preventScroll: true });
    textarea.setSelectionRange(draft.start, draft.end);
  }
  if (draft.listScroll != null && space.list) space.list.scrollTop = draft.listScroll;
}

// ---------- comment wall ----------

// The comment box is a contenteditable div rather than a <textarea>: phone keyboards
// (Gboard, Samsung) only enable their GIF/sticker button in fields that accept rich
// content. We keep it plain text and give it the bits of the textarea API we use
// (value, selectionStart/End, setSelectionRange), so the rest of the code doesn't care.
function plainEditor(el) {
  if (!el || el._plain) return el;
  el._plain = true;

  // Caret position as an offset into the text.
  const offsetOf = (node, offset) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    range.setEnd(node, offset);
    return range.toString().length;
  };
  const selection = () => {
    const sel = getSelection();
    if (!sel.rangeCount || !el.contains(sel.anchorNode)) return null;
    const r = sel.getRangeAt(0);
    return [offsetOf(r.startContainer, r.startOffset), offsetOf(r.endContainer, r.endOffset)];
  };
  const pointAt = (pos) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node;
    let last = null;
    while ((node = walker.nextNode())) {
      if (pos <= node.length) return [node, pos];
      pos -= node.length;
      last = node;
    }
    return last ? [last, last.length] : [el, 0];
  };
  const text = () => el.textContent;
  const setText = (value) => {
    el.textContent = value;
    // A trailing newline only shows (and takes the caret) with something after it.
    if (value.endsWith("\n")) el.append(Object.assign(document.createElement("br"), { className: "end" }));
    el.classList.toggle("empty", !value);
  };

  Object.defineProperties(el, {
    value: { get: text, set: setText },
    selectionStart: { get: () => selection()?.[0] ?? text().length },
    selectionEnd: { get: () => selection()?.[1] ?? text().length },
  });
  el.setSelectionRange = (start, end = start) => {
    const range = document.createRange();
    range.setStart(...pointAt(start));
    range.setEnd(...pointAt(end));
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  };
  const insertText = (str) => {
    const [start, end] = selection() || [text().length, text().length];
    setText(text().slice(0, start) + str + text().slice(end));
    el.setSelectionRange(start + str.length);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };

  // Keep it plain text: new lines become "\n", pasted rich text becomes text, and
  // anything else the browser slips in (a <div>, a <br>, an <img>) is flattened.
  el.addEventListener("beforeinput", (ev) => {
    if (ev.inputType === "insertParagraph" || ev.inputType === "insertLineBreak") {
      ev.preventDefault();
      insertText("\n");
    }
  });
  el.addEventListener("paste", (ev) => {
    const files = [...(ev.clipboardData?.files || [])];
    ev.preventDefault();
    if (files.length) {
      el.dispatchEvent(new CustomEvent("media", { detail: files }));
      return;
    }
    insertText((ev.clipboardData?.getData("text/plain") || "").replace(/\r\n?/g, "\n"));
  });
  el.addEventListener("drop", (ev) => {
    const files = [...(ev.dataTransfer?.files || [])];
    if (!files.length) return;
    ev.preventDefault();
    el.dispatchEvent(new CustomEvent("media", { detail: files }));
  });
  el.addEventListener("input", () => {
    if (el.querySelector("*:not(br.end)") || el.querySelectorAll("br").length > 1) {
      // Something rich got in (e.g. a keyboard inserted an image): keep only the text.
      const imgs = [...el.querySelectorAll("img")].map((i) => i.src).filter(Boolean);
      const pos = el.selectionStart;
      setText(el.innerText.replace(/\n$/, ""));
      el.setSelectionRange(Math.min(pos, text().length));
      if (imgs.length) el.dispatchEvent(new CustomEvent("media", { detail: imgs }));
    }
    el.classList.toggle("empty", !text());
  });
  el.classList.toggle("empty", !text());
  return el;
}

const EMOJIS = [
  "😂", "🥰", "😍", "😘", "😎", "🤩", "🥳", "😭", "🤣", "😅", "🙏", "👏",
  "🙌", "💃", "🕺", "👀", "🔥", "✨", "🎉", "🎊", "🍾", "🥂", "🍷", "🍸",
  "🍕", "🥐", "🧀", "🎶", "🎵", "🚇", "🗼", "🇫🇷", "❤️", "💜", "💖", "👍",
  "😴", "🤔", "🙈", "😱", "💯", "🫶",
];

const QUICK_REACTIONS = ["❤️", "😂", "😮", "😢", "🙏", "🔥", "🎉", "👍"];

const GIF_LINE = /^\[gif:([A-Za-z0-9]+)\]$/;
const gifUrl = (id) => `https://media.giphy.com/media/${id}/200w.webp`;
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Escapes a comment's text and highlights "@Name" for names we know (longest first, so
// "@Marie Claire" wins over "@Marie").
function formatCommentText(text, names, myName) {
  const sorted = [...new Set(names)].filter(Boolean).sort((a, b) => b.length - a.length);
  if (!sorted.length) return esc(text);
  const re = new RegExp(`@(${sorted.map(escRe).join("|")})(?![\\p{L}\\p{N}])`, "giu");
  let out = "";
  let last = 0;
  for (const m of text.matchAll(re)) {
    out += esc(text.slice(last, m.index));
    const isMe = m[1].toLowerCase() === myName.toLowerCase();
    out += `<span class="mention${isMe ? " me" : ""}">${esc(m[0])}</span>`;
    last = m.index + m[0].length;
  }
  return out + esc(text.slice(last));
}

const REPLY_LINE = /^\[reply:([A-Za-z0-9_-]{1,40})\]$/;

// Splits a stored comment into its text, the GIFs it carries ("[gif:ID]" lines) and the
// comment it answers (a first "[reply:ID]" line).
// Photos/GIFs from the phone: "[img:ID:WxH]" lines, files served by the Worker from R2.
const IMG_LINE = /^\[img:([A-Za-z0-9_-]{8,40}):(\d+)x(\d+)\]$/;

function parseComment(body) {
  const gifs = [];
  const pics = [];
  const lines = [];
  let replyTo = null;
  for (const [i, line] of body.split("\n").entries()) {
    const r = i === 0 && line.trim().match(REPLY_LINE);
    const m = line.trim().match(GIF_LINE);
    const p = line.trim().match(IMG_LINE);
    if (r) replyTo = r[1];
    else if (m) gifs.push(m[1]);
    else if (p) pics.push({ id: p[1], width: +p[2], height: +p[3] });
    else lines.push(line);
  }
  return { text: lines.join("\n").trim(), gifs, pics, replyTo };
}

const mediaLabel = ({ gifs, pics }) => (pics.length ? t("Photo") : gifs.length ? "GIF" : "");

// One-line preview of a comment for quotes.
function quoteText(body) {
  const parsed = parseComment(body);
  const text = parsed.text.replace(/\s+/g, " ");
  return (text.length > 80 ? text.slice(0, 77) + "…" : text) || mediaLabel(parsed);
}

function mentionsMe(text, myName) {
  const re = new RegExp(`@${escRe(myName)}(?![\\p{L}\\p{N}])`, "iu");
  return re.test(text);
}

// Pictures waiting to go out with the next comment. Kept outside setupComments so a
// redraw of the page (live updates) doesn't drop them.
const MAX_COMMENT_PICS = 4;
let pendingPics = [];

// Photos are shrunk like album photos; GIFs are sent as they are so they keep moving.
async function uploadCommentPicture(eventId, token, file) {
  let blob = file;
  let width;
  let height;
  if (file.type === "image/gif" && file.size <= 4_000_000) {
    const bitmap = await createImageBitmap(file);
    [width, height] = [bitmap.width, bitmap.height];
    bitmap.close?.();
  } else {
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      throw new Error(t("Impossible de lire cette image"));
    }
    try {
      ({ blob, width, height } = await encodeJpeg(bitmap, 1600, 1_900_000));
    } finally {
      bitmap.close?.();
    }
  }
  let res;
  try {
    res = await fetch(`/api/parties/${eventId}/comment-images`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": blob.type || "image/jpeg", "X-Lang": LANG },
      body: blob,
    });
  } catch {
    throw new Error(t("Impossible de joindre le serveur. Vérifiez votre connexion."));
  }
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || t("Erreur ({status})", { status: res.status }));
  return `[img:${out.id}:${width}x${height}]`;
}

// ----- older comments -----
// The event (and so the live poll, and the answer to a post, a reaction…) carries the latest 200
// comments only: "the window". "Voir les commentaires plus anciens" fetches the pages before it
// (GET …/comments?before=<seq>&limit=…) and what was loaded is kept here, outside setupComments,
// so that a redraw of the whole page keeps it too.
//   floor  seq of the oldest comment loaded: the loaded range is [floor, start of the window[
//   list   the comments of that range, oldest first
//   refs   comments those pages quote or pin without holding them (see commentRefs in src/index.ts)
//   more   older comments exist before `floor`: the button stays
// Never stale: nothing here is patched by hand. Each time the event changed (a poll that
// brought new data, the answer to one of my own changes) the whole loaded range is fetched
// again (refreshOlder: one request per 200 comments), so an old comment that was edited, reacted
// to or deleted shows as it now is, and a deleted one can't come back. An idle poll
// ({unchanged: true}) fetches nothing and keeps everything.
const OLDER_PAGE = 50;
let olderComments = null; // { eventId, floor, list, refs, more, stale }

// `initial`, and what draw-related functions take: anything with { comments, commentsMore, commentRefs }.
function setupComments(eventId, me, initial, token, guests) {
  const list = document.getElementById("comments");
  const pinnedBox = document.getElementById("pinned");
  const form = document.getElementById("comment-form");
  const textarea = plainEditor(form.querySelector(".comment-input"));
  const sendBtn = form.querySelector("button[type=submit]");
  let lastKey = null;
  // Everyone we can tag: guests, plus authors of comments (in case someone joined since).
  const people = new Map(guests.map((g) => [g.id, g.name]));
  // The window: what the server last sent. currentComments: the loaded older ones, then the window.
  let win = { comments: [], more: false, refs: [] };
  let currentComments = [];
  let lookup = new Map(); // id -> comment, with the ones that are only quoted or pinned
  let loadingOlder = false;
  if (olderComments?.eventId !== eventId) olderComments = null;
  const setWindow = (payload) => {
    const next = payload.comments || [];
    const o = olderComments;
    if (o && !next.length) olderComments = null; // no comment left at all
    else if (o) {
      // The window moved on (new comments): what it no longer holds joins the loaded range.
      const last = o.list.at(-1)?.seq ?? 0;
      o.list.push(...win.comments.filter((c) => c.seq > last && c.seq < next[0].seq));
    }
    win = { comments: next, more: !!payload.commentsMore, refs: payload.commentRefs || [] };
  };
  const merged = () => {
    const o = olderComments;
    if (!o || !win.comments.length) return win.comments;
    return [...o.list.filter((c) => c.seq < win.comments[0].seq), ...win.comments];
  };
  const hasOlder = () => (olderComments ? olderComments.more : win.more);

  // ----- in-app notifications: who liked my comments or tagged me -----
  // Built from the comments we already poll. "Seen" is the newest server timestamp the
  // guest has looked at, kept in this browser with their identity.
  const bell = document.getElementById("bell");
  const bellCount = document.getElementById("bell-count");
  const panel = document.getElementById("notif-panel");
  const baseTitle = document.title;
  let notifs = [];
  let initialNotifs = true;
  let lastNewest = "";

  const snippet = (body) => {
    const parsed = parseComment(body);
    const text = parsed.text.length > 60 ? parsed.text.slice(0, 57) + "…" : parsed.text;
    return text || mediaLabel(parsed);
  };

  function updateNotifications(comments) {
    const list = [];
    const byId = lookup;
    for (const c of comments) {
      const parsed = parseComment(c.body);
      if (c.guestId !== me.id && parsed.replyTo && byId.get(parsed.replyTo)?.guestId === me.id) {
        list.push({ kind: "reply", from: c.name, at: c.createdAt, id: c.id, text: snippet(c.body) });
        continue;
      }
      if (c.guestId === me.id) {
        for (const l of c.likes || []) {
          if (l.guestId !== me.id) list.push({ kind: "like", emoji: l.emoji || "❤️", from: l.name, at: l.at, id: c.id, text: snippet(c.body) });
        }
      } else if (mentionsMe(parsed.text, me.name)) {
        list.push({ kind: "mention", from: c.name, at: c.createdAt, id: c.id, text: snippet(c.body) });
      }
    }
    notifs = list.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 30);
    const seen = getIdentity(eventId)?.notifSeen || "";
    const unread = notifs.filter((n) => n.at > seen);
    bellCount.hidden = !unread.length;
    bellCount.textContent = unread.length > 9 ? "9+" : String(unread.length);
    document.title = unread.length ? `(${unread.length}) ${baseTitle}` : baseTitle;
    // Something new arrived while the page was open: say so.
    const newest = notifs[0]?.at || "";
    if (!initialNotifs && newest > lastNewest && unread.length && unread[0].at > lastNewest) toast(notifText(unread[0]), 4000);
    lastNewest = newest > lastNewest ? newest : lastNewest;
    if (!panel.hidden) drawPanel(seen);
  }

  const notifVerb = (n) =>
    n.kind === "like" ? t("a réagi {emoji} à votre commentaire", { emoji: n.emoji }) : n.kind === "reply" ? t("a répondu à votre commentaire") : t("vous a tagué·e");
  const notifText = (n) => `${n.from} ${notifVerb(n)}`;

  function drawPanel(seen) {
    panel.innerHTML = `<h2>${t("Notifications")}</h2>${
      notifs.length
        ? `<ul class="notifs">${notifs
            .map(
              (n) => `<li class="${n.at > seen ? "unread" : ""}"><button data-goto="${esc(n.id)}">
                ${avatar(n.from, "sm")}
                <span class="notif-text"><span><strong>${esc(n.from)}</strong> ${esc(notifVerb(n))}${n.text ? t(" : « {text} »", { text: esc(n.text) }) : ""}</span>
                <span class="muted small">${esc(formatAgo(n.at))}</span></span>
              </button></li>`,
            )
            .join("")}</ul>`
        : `<p class="muted small">${t("Rien pour l'instant. Quand quelqu'un aime votre commentaire ou vous tague avec @{name}, ça s'affichera ici.", { name: esc(me.name) })}</p>`
    }`;
  }

  const setPanel = (open) => {
    panel.hidden = !open;
    bell.setAttribute("aria-expanded", String(open));
    if (!open) return;
    drawPanel(getIdentity(eventId)?.notifSeen || "");
    // Opening the bell marks everything as read.
    if (notifs[0]) setIdentity(eventId, { notifSeen: notifs[0].at });
    bellCount.hidden = true;
    document.title = baseTitle;
  };
  bell.addEventListener("click", () => setPanel(panel.hidden));
  panel.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-goto]");
    if (!btn) return;
    setPanel(false);
    const li = document.getElementById(`c-${btn.dataset.goto}`);
    if (!li) return;
    li.scrollIntoView({ block: "center", behavior: "smooth" });
    li.classList.remove("flash");
    void li.offsetWidth;
    li.classList.add("flash");
  });

  const signature = (c) => c.id + c.name + c.editedAt + (c.pinned ? "📌" : "") + c.body.length + (c.likes || []).map((l) => l.guestId + l.emoji).join("+");
  // The comments on screen right now, with where each one is: after a redraw the first of them
  // that is still there is put back at the same place (scroll position kept when older
  // comments are inserted above, or when one above is deleted).
  const visibleComments = () => {
    const box = list.getBoundingClientRect();
    const top = Math.max(box.top, 0);
    const bottom = Math.min(box.bottom, innerHeight);
    const seen = [];
    for (const li of list.querySelectorAll("li[id^='c-']")) {
      const r = li.getBoundingClientRect();
      if (r.top >= bottom) break;
      if (r.bottom > top) seen.push({ id: li.id, top: r.top });
    }
    return seen;
  };

  const draw = () => {
    const comments = merged();
    currentComments = comments;
    const refs = [...win.refs, ...(olderComments?.refs || [])];
    lookup = new Map([...refs, ...comments].map((c) => [c.id, c]));
    // The page's copy of the event stays whole (the window, as the server sends it), for redraws that don't fetch anything.
    if (space?.eventId === eventId && space.data) Object.assign(space.data, { comments: win.comments, commentsMore: win.more, commentRefs: win.refs });
    for (const c of comments) people.set(c.guestId, c.name);
    updateNotifications(comments);
    const older = hasOlder();
    const key = `${older}${loadingOlder}|${comments.map(signature).join()}|${refs.map(signature).join()}`;
    if (key === lastKey) {
      // Same comments: just refresh the "x min ago" labels.
      for (const el of list.querySelectorAll("[data-at]")) el.textContent = formatAgo(el.dataset.at);
      return;
    }
    const scrolls = list.scrollHeight > list.clientHeight + 1;
    const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
    const anchors = list.dataset.ready && !(scrolls && nearBottom) ? visibleComments() : [];
    lastKey = key;
    const names = [...people.values()];
    const byId = lookup;
    // The host's pinned message stays above the wall; tapping it jumps to it.
    const pinned = win.comments.find((c) => c.pinned) || win.refs.find((c) => c.pinned) || comments.find((c) => c.pinned);
    pinnedBox.innerHTML = pinned
      ? `<button class="pinned" data-goto-comment="${esc(pinned.id)}">
           <span class="pinned-label">${icon("pinned")} ${t("Épinglé")} · ${esc(pinned.name)}</span>
           <span class="pinned-text">${esc(quoteText(pinned.body))}</span>
         </button>`
      : "";
    const olderRow = older
      ? `<li class="older"><button type="button" class="link small" data-older${loadingOlder ? " disabled" : ""}>${loadingOlder ? t("Chargement…") : t("Voir les commentaires plus anciens")}</button></li>`
      : "";
    list.innerHTML = comments.length
      ? olderRow +
        comments
          .map((c, i) => {
            const { text, gifs, pics, replyTo } = parseComment(c.body);
            const parent = replyTo ? byId.get(replyTo) : null;
            const quote = replyTo
              ? parent
                ? `<button class="quote" data-goto-comment="${esc(parent.id)}"><strong>${esc(parent.guestId === me.id ? t("Vous") : parent.name)}</strong><span>${esc(quoteText(parent.body))}</span></button>`
                : `<div class="quote gone"><span>${t("Message supprimé")}</span></div>`
              : "";
            const mine = c.guestId === me.id;
            const tagged = !mine && mentionsMe(text, me.name);
            // Messages in a row from the same person are grouped, like in a chat app.
            const cont = i > 0 && comments[i - 1].guestId === c.guestId;
            const likes = c.likes || [];
            const myEmoji = likes.find((l) => l.guestId === me.id)?.emoji || "";
            const groups = new Map();
            for (const l of likes) groups.set(l.emoji || "❤️", [...(groups.get(l.emoji || "❤️") || []), l.guestId === me.id ? t("Vous") : l.name]);
            const onlyMedia = !text && !quote && (gifs.length || pics.length);
            return `<li id="c-${esc(c.id)}" class="comment ${mine ? "mine" : "theirs"} ${cont ? "cont" : ""} ${tagged ? "tagged" : ""} ${c.pinned ? "is-pinned" : ""}">
              <span class="swipe-reply" aria-hidden="true">${icon("reply")}</span>
              ${mine ? "" : avatar(c.name)}
              <div class="bubble-wrap">
                <div class="bubble ${onlyMedia ? "media-only" : ""}">
                  ${mine || cont ? "" : `<strong class="author" style="--hue:${hueOf(c.name)}">${esc(c.name)}</strong>`}
                  ${quote}
                  ${text ? `<p>${formatCommentText(text, names, me.name)}</p>` : ""}
                  ${gifs.map((id) => `<img class="comment-gif" src="${gifUrl(id)}" alt="GIF" loading="lazy">`).join("")}
                  ${
                    pics.length
                      ? `<div class="comment-pics ${pics.length > 1 ? "multi" : ""}">${pics
                          .map((p) => {
                            const src = `/api/parties/${esc(eventId)}/comment-images/${esc(p.id)}`;
                            return `<a href="${src}" target="_blank" rel="noopener"><img src="${src}" alt="${esc(t("Photo"))}" loading="lazy" width="${p.width}" height="${p.height}"></a>`;
                          })
                          .join("")}</div>`
                      : ""
                  }
                  <span class="stamp">${c.pinned ? `<span title="${esc(t("Épinglé"))}">${icon("pinned")}</span>` : ""}${c.editedAt ? `<span class="edited">${t("modifié")}</span>` : ""}<span data-at="${esc(c.createdAt)}">${esc(formatAgo(c.createdAt))}</span></span>
                </div>
                ${
                  groups.size
                    ? `<div class="comment-foot">${[...groups]
                        .map(
                          ([e, names]) =>
                            `<button class="reaction ${e === myEmoji ? "on" : ""}" data-react="${esc(c.id)}" data-emoji="${esc(e)}" aria-pressed="${e === myEmoji}" title="${esc(names.join(", "))}">${esc(e)}${names.length > 1 ? ` <span>${names.length}</span>` : ""}</button>`,
                        )
                        .join("")}</div>`
                    : ""
                }
              </div>
              <button class="more-btn" data-menu="${esc(c.id)}" aria-label="${esc(t("Options du message"))}" title="${esc(t("Options"))}">⋯</button>
            </li>`;
          })
          .join("")
      : `<li class="empty muted small">${t("Pas encore de commentaires. Lancez-vous !")}</li>`;
    if (nearBottom || !list.dataset.ready) list.scrollTop = list.scrollHeight;
    for (const a of anchors) {
      const li = document.getElementById(a.id);
      if (!li) continue;
      const moved = li.getBoundingClientRect().top - a.top;
      if (Math.abs(moved) >= 1) {
        if (list.scrollHeight > list.clientHeight + 1) list.scrollTop += moved;
        else window.scrollBy(0, moved); // a wall that doesn't scroll by itself
      }
      break;
    }
    list.dataset.ready = "1";
  };
  setWindow(initial);
  draw();
  initialNotifs = false;

  // ----- older comments: one page more, and keeping the loaded range fresh (see olderComments) -----
  const alive = () => space?.eventId === eventId && document.body.contains(list);
  const commentsPage = (before, limit) => api(`/parties/${eventId}/comments?before=${before}&limit=${limit}`, { token });
  // One at a time: a page being loaded and a refresh never cross.
  let olderQueue = Promise.resolve();
  const queued = (fn) => (olderQueue = olderQueue.then(fn, fn));

  // Loads the page before the oldest comment shown; with `until`, as many pages as it takes
  // to reach the comment of that seq (tapping a quote of, or the pinned banner for, an old message).
  const loadOlder = (until = null) =>
    queued(async () => {
      loadingOlder = true;
      draw();
      try {
        for (let pages = 0; pages < 25 && hasOlder(); pages++) {
          const o = olderComments;
          const before = merged()[0]?.seq;
          if (!before) break;
          const page = await commentsPage(before, until == null ? OLDER_PAGE : 200);
          if (!alive()) return;
          const got = page.comments || [];
          olderComments = {
            eventId,
            floor: got[0]?.seq ?? o?.floor ?? before,
            list: [...got, ...(o?.list || [])],
            refs: [...(page.commentRefs || []), ...(o?.refs || [])],
            more: !!page.commentsMore,
            stale: !!o?.stale,
          };
          if (until == null || olderComments.floor <= until) break;
        }
      } catch (err) {
        toast(err.message);
      } finally {
        loadingOlder = false;
        if (alive()) draw();
      }
    });

  // Fetches the loaded range again, newest page first, down to `floor`.
  let refreshPending = false;
  const refreshOlder = () => {
    if (!olderComments || refreshPending) return;
    refreshPending = true;
    queued(async () => {
      refreshPending = false;
      const o = olderComments;
      const first = win.comments[0]?.seq;
      if (!o || !first || !alive()) return;
      try {
        let cursor = first;
        let fresh = [];
        const refs = [];
        let more = false;
        while (cursor > o.floor) {
          const page = await commentsPage(cursor, 200);
          if (!alive()) return;
          const got = page.comments || [];
          fresh = [...got.filter((c) => c.seq >= o.floor), ...fresh];
          refs.push(...(page.commentRefs || []));
          more = !!page.commentsMore || got.some((c) => c.seq < o.floor);
          if (!got.length || !page.commentsMore) break;
          cursor = got[0].seq;
        }
        // The window moved while this was loading: the refresh that change asked for does it.
        if (olderComments !== o || win.comments[0]?.seq !== first) return;
        olderComments = { eventId, floor: o.floor, list: fresh, refs, more, stale: false };
        draw();
      } catch {
        o.stale = true; // offline…: tried again at the next poll
      }
    });
  };
  // A page that was redrawn as a whole (renderSpace) starts from what was loaded before.
  refreshOlder();

  // GIFs load after the list is drawn: keep the newest comment in view if we were at the bottom.
  let stickToBottom = true;
  list.addEventListener("scroll", () => {
    stickToBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  });
  list.addEventListener(
    "load",
    () => {
      if (stickToBottom) list.scrollTop = list.scrollHeight;
    },
    true,
  );


  // ----- inserting into the text box -----
  const insert = (str, { replaceBefore = 0 } = {}) => {
    const start = textarea.selectionStart ?? textarea.value.length;
    const end = textarea.selectionEnd ?? start;
    textarea.value = textarea.value.slice(0, start - replaceBefore) + str + textarea.value.slice(end);
    const caret = start - replaceBefore + str.length;
    textarea.focus();
    textarea.setSelectionRange(caret, caret);
    updateMentions();
  };

  // Replying quotes the comment above the text box; the reply is sent with a
  // "[reply:ID]" first line so everyone sees what it answers.
  const replyBar = document.getElementById("reply-bar");
  let replyTo = null;
  let editing = null; // the comment being edited, if any
  const setReply = (comment) => {
    if (comment && editing) setEdit(null);
    replyTo = comment ? comment.id : null;
    replyBar.hidden = !comment;
    replyBar.innerHTML = comment
      ? `<span class="reply-label"><span>${icon("reply")} ${t("Réponse à <strong>{name}</strong>", { name: esc(comment.name) })}</span><span class="muted">${esc(quoteText(comment.body))}</span></span>
         <button type="button" class="link small" id="reply-cancel" aria-label="${esc(t("Annuler la réponse"))}">${icon("x")}</button>`
      : "";
  };
  // Editing loads the comment's text into the box; its GIFs, pictures and the
  // message it answers are kept as they are.
  function setEdit(comment) {
    const wasEditing = editing;
    editing = comment ? comment.id : null;
    if (comment) {
      replyTo = null;
      replyBar.hidden = false;
      replyBar.classList.add("editing");
      replyBar.innerHTML = `<span class="reply-label"><span>${icon("pencil")} ${t("Modification de votre commentaire")}</span><span class="muted">${esc(quoteText(comment.body))}</span></span>
         <button type="button" class="link small" id="reply-cancel" aria-label="${esc(t("Annuler la modification"))}">${icon("x")}</button>`;
      textarea.value = parseComment(comment.body).text;
    } else {
      replyBar.classList.remove("editing");
      if (!replyTo) {
        replyBar.hidden = true;
        replyBar.innerHTML = "";
      }
      if (wasEditing) textarea.value = "";
    }
    sendBtn.textContent = comment ? t("Enregistrer") : t("Envoyer");
  }
  replyBar.addEventListener("click", (ev) => {
    if (!ev.target.closest("#reply-cancel")) return;
    if (editing) setEdit(null);
    else setReply(null);
  });

  const findComment = (id) => currentComments.find((c) => c.id === id);

  const reply = (commentId) => {
    const comment = findComment(commentId);
    if (comment) setReply(comment);
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    form.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  const startEdit = (commentId) => {
    const comment = findComment(commentId);
    if (!comment) return;
    setEdit(comment);
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    form.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  // What one of my own changes answered with: shown, and as fresh as the server (see trackWrite).
  // `removedId`: the comment I just deleted, taken out of the loaded older ones at once.
  const drawAnswer = (answer, removedId) => {
    if (removedId && olderComments) olderComments.list = olderComments.list.filter((c) => c.id !== removedId);
    setWindow(answer);
    draw();
    keepRev(eventId, answer);
    refreshOlder();
  };
  const react = async (commentId, emoji) => {
    // Tapping your own reaction again removes it; any other emoji replaces it.
    const mine = findComment(commentId)?.likes?.find((l) => l.guestId === me.id)?.emoji;
    const body = mine === emoji ? { liked: false } : { liked: true, emoji };
    drawAnswer(await api(`/parties/${eventId}/comments/${commentId}/like`, { method: "PUT", body, token }));
  };
  const flashComment = async (id) => {
    // A quoted or pinned message that is older than what is loaded: load up to it first.
    const known = lookup.get(id);
    if (!document.getElementById(`c-${id}`) && known?.seq && hasOlder()) await loadOlder(known.seq);
    const target = document.getElementById(`c-${id}`);
    if (!target) return;
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    target.classList.remove("flash");
    void target.offsetWidth;
    target.classList.add("flash");
  };

  // ----- the message menu: long-press a message (or tap ⋯) -----
  // Reactions on top, then Répondre / Modifier / Épingler / Copier / Supprimer.
  const sheet = document.createElement("dialog");
  sheet.className = "sheet";
  document.body.querySelector("dialog.sheet")?.remove();
  document.body.append(sheet);
  // Letting go after a long-press sends a click to whatever is under the finger, which is
  // now the menu: ignore clicks there until a new touch starts inside the menu.
  let heldOpen = false;
  sheet.addEventListener("pointerdown", () => (heldOpen = false));
  sheet.addEventListener(
    "click",
    (ev) => {
      if (heldOpen) {
        heldOpen = false;
        ev.stopImmediatePropagation();
        return;
      }
      if (ev.target === sheet) sheet.close(); // tap on the backdrop
    },
    true,
  );

  function openMenu(commentId) {
    const c = findComment(commentId);
    if (!c || sheet.open) return;
    const { text } = parseComment(c.body);
    const mine = c.guestId === me.id;
    const likes = c.likes || [];
    const myEmoji = likes.find((l) => l.guestId === me.id)?.emoji || "";
    const action = (act, icon, label, cls = "") => `<button type="button" class="sheet-item ${cls}" data-act="${act}"><span>${icon}</span>${label}</button>`;
    sheet.innerHTML = `
      <div class="sheet-reactions">
        ${QUICK_REACTIONS.map((e) => `<button type="button" data-emoji="${e}" class="${e === myEmoji ? "on" : ""}">${e}</button>`).join("")}
        <button type="button" class="more" data-act="more-emojis" aria-label="${esc(t("Plus d'emojis"))}">＋</button>
      </div>
      <div class="sheet-more" hidden>${EMOJIS.filter((e) => !QUICK_REACTIONS.includes(e)).map((e) => `<button type="button" data-emoji="${e}" class="${e === myEmoji ? "on" : ""}">${e}</button>`).join("")}</div>
      <div class="sheet-preview"><strong>${esc(mine ? t("Vous") : c.name)}</strong><span>${esc(quoteText(c.body))}</span></div>
      ${likes.length ? `<p class="sheet-likers">${likes.map((l) => `${esc(l.emoji || "❤️")} ${esc(l.guestId === me.id ? t("Vous") : l.name)}`).join(" · ")}</p>` : ""}
      <div class="sheet-actions">
        ${action("reply", icon("reply"), t("Répondre"))}
        ${mine && text ? action("edit", icon("pencil"), t("Modifier")) : ""}
        ${me.isHost ? action("pin", icon("pinned"), c.pinned ? t("Désépingler") : t("Épingler en haut")) : ""}
        ${text && navigator.clipboard ? action("copy", icon("copy"), t("Copier le texte")) : ""}
        ${mine || me.isHost ? action("delete", icon("trash"), t("Supprimer"), "danger") : ""}
      </div>
      <button type="button" class="sheet-cancel" data-act="close">${t("Annuler")}</button>`;
    sheet.dataset.comment = commentId;
    sheet.showModal();
    navigator.vibrate?.(10);
  }

  sheet.addEventListener("click", async (ev) => {
    const btn = ev.target.closest("button");
    if (!btn) return;
    const id = sheet.dataset.comment;
    const c = findComment(id);
    if (btn.dataset.emoji) {
      sheet.close();
      return withBusy(btn, () => react(id, btn.dataset.emoji));
    }
    const act = btn.dataset.act;
    if (act === "more-emojis") {
      btn.hidden = true;
      sheet.querySelector(".sheet-more").hidden = false;
      return;
    }
    if (act !== "delete") sheet.close();
    if (!c || act === "close") return;
    if (act === "reply") return reply(id);
    if (act === "edit") return startEdit(id);
    if (act === "copy") {
      await navigator.clipboard.writeText(parseComment(c.body).text).catch(() => {});
      return toast(t("Texte copié"));
    }
    if (act === "pin") {
      return withBusy(btn, async () => {
        const pinned = !c.pinned;
        drawAnswer(await api(`/parties/${eventId}/comments/${id}/pin`, { method: "PUT", body: { pinned }, token }));
        toast(pinned ? t("Message épinglé en haut des commentaires") : t("Message désépinglé"));
      });
    }
    if (act === "delete") {
      if (!confirm(t("Supprimer ce message ?"))) return;
      sheet.close();
      return withBusy(btn, async () => {
        drawAnswer(await api(`/parties/${eventId}/comments/${id}`, { method: "DELETE", token }), id);
        toast(t("Message supprimé"));
      });
    }
  });

  pinnedBox.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-goto-comment]");
    if (btn) flashComment(btn.dataset.gotoComment);
  });

  let suppressClick = false;
  list.addEventListener("click", (ev) => {
    if (suppressClick) {
      suppressClick = false;
      ev.preventDefault();
      return;
    }
    if (ev.target.closest("[data-older]")) return loadOlder();
    const quoteBtn = ev.target.closest("[data-goto-comment]");
    if (quoteBtn) return flashComment(quoteBtn.dataset.gotoComment);
    const menuBtn = ev.target.closest("[data-menu]");
    if (menuBtn) return openMenu(menuBtn.dataset.menu);
    const reactBtn = ev.target.closest("[data-react]");
    if (reactBtn) return withBusy(reactBtn, () => react(reactBtn.dataset.react, reactBtn.dataset.emoji));
  });
  // Double-tap a message to send a heart reaction, like on Instagram.
  list.addEventListener("dblclick", (ev) => {
    const li = ev.target.closest("li[id^='c-']");
    if (!li || ev.target.closest("button, a")) return;
    const mine = findComment(li.id.slice(2))?.likes?.find((l) => l.guestId === me.id)?.emoji;
    if (mine !== "❤️") react(li.id.slice(2), "❤️").catch((err) => toast(err.message));
  });

  // ----- touch gestures: long-press opens the menu, swipe right replies -----
  let gesture = null;
  const SWIPE_REPLY = 60;
  const resetSwipe = (li) => {
    li.style.transition = "transform 0.2s ease";
    li.style.transform = "";
    li.style.removeProperty("--swipe");
    setTimeout(() => (li.style.transition = ""), 200);
  };
  list.addEventListener("pointerdown", (ev) => {
    suppressClick = false; // a new touch: whatever the last gesture swallowed is over
    const li = ev.target.closest("li[id^='c-']");
    if (!li || ev.button > 0 || ev.target.closest(".more-btn, .reaction")) return;
    gesture = { li, id: li.id.slice(2), x: ev.clientX, y: ev.clientY, pointer: ev.pointerId, swiping: false, touch: ev.pointerType !== "mouse" };
    gesture.timer = setTimeout(() => {
      if (!gesture || gesture.swiping) return;
      suppressClick = true;
      const id = gesture.id;
      gesture = null;
      openMenu(id);
      heldOpen = sheet.open;
    }, 450);
  });
  list.addEventListener("pointermove", (ev) => {
    if (!gesture || ev.pointerId !== gesture.pointer) return;
    const dx = ev.clientX - gesture.x;
    const dy = ev.clientY - gesture.y;
    if (!gesture.swiping) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      clearTimeout(gesture.timer);
      // Only a mostly horizontal drag to the right on a touch screen is a swipe.
      if (!gesture.touch || dx < 0 || Math.abs(dy) > Math.abs(dx)) {
        gesture = null;
        return;
      }
      gesture.swiping = true;
      gesture.li.setPointerCapture?.(ev.pointerId);
    }
    const shift = Math.max(0, Math.min(dx, SWIPE_REPLY + 20));
    gesture.li.style.transform = `translateX(${shift}px)`;
    gesture.li.style.setProperty("--swipe", Math.min(shift / SWIPE_REPLY, 1));
    if (shift >= SWIPE_REPLY && !gesture.armed) navigator.vibrate?.(8);
    gesture.armed = shift >= SWIPE_REPLY;
  });
  const endGesture = (ev) => {
    if (!gesture) return;
    clearTimeout(gesture.timer);
    const g = gesture;
    gesture = null;
    if (!g.swiping) return;
    suppressClick = ev.type === "pointerup";
    resetSwipe(g.li);
    if (g.armed && ev.type === "pointerup") reply(g.id);
  };
  list.addEventListener("pointerup", endGesture);
  list.addEventListener("pointercancel", endGesture);
  list.addEventListener("scroll", () => {
    if (gesture && !gesture.swiping) {
      clearTimeout(gesture.timer);
      gesture = null;
    }
  });
  list.addEventListener("contextmenu", (ev) => {
    const li = ev.target.closest("li[id^='c-']");
    if (!li || ev.target.closest("a, img")) return;
    ev.preventDefault();
    // Right-click on a computer opens the menu (on phones the long-press already did).
    if (!sheet.open && matchMedia("(pointer: fine)").matches) openMenu(li.id.slice(2));
  });

  // ----- @mention suggestions -----
  const mentionList = document.getElementById("mention-list");
  let mentionQuery = null; // text typed after "@", or null when not tagging
  let mentionIndex = 0;

  const mentionMatches = () => {
    const q = mentionQuery.toLowerCase();
    return [...new Set(people.values())]
      .filter((n) => n !== me.name && n.toLowerCase().includes(q))
      .sort((a, b) => b.toLowerCase().startsWith(q) - a.toLowerCase().startsWith(q) || a.localeCompare(b))
      .slice(0, 8);
  };

  function updateMentions() {
    const before = textarea.value.slice(0, textarea.selectionStart ?? 0);
    const m = before.match(/(?:^|\s)@([^\s@]{0,20})$/u);
    mentionQuery = m ? m[1] : null;
    const matches = mentionQuery === null ? [] : mentionMatches();
    if (!matches.length) {
      mentionList.hidden = true;
      return;
    }
    mentionIndex = Math.min(mentionIndex, matches.length - 1);
    mentionList.innerHTML = matches
      .map(
        (n, i) =>
          `<li role="option" aria-selected="${i === mentionIndex}"><button type="button" data-mention="${esc(n)}">${avatar(n, "sm")} ${esc(n)}</button></li>`,
      )
      .join("");
    mentionList.hidden = false;
  }

  const pickMention = (name) => {
    insert(`@${name} `, { replaceBefore: mentionQuery.length + 1 });
    mentionList.hidden = true;
  };

  mentionList.addEventListener("mousedown", (ev) => ev.preventDefault()); // keep focus in the text box
  mentionList.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-mention]");
    if (btn) pickMention(btn.dataset.mention);
  });
  textarea.addEventListener("input", () => {
    mentionIndex = 0;
    updateMentions();
  });
  textarea.addEventListener("click", updateMentions);
  // Hide suggestions when focus really leaves the text box (the @ button hands focus straight back).
  textarea.addEventListener("blur", () =>
    setTimeout(() => {
      if (document.activeElement !== textarea) mentionList.hidden = true;
    }, 150),
  );
  const mentionBtn = document.getElementById("mention-open");
  mentionBtn.addEventListener("mousedown", (ev) => ev.preventDefault()); // keep the keyboard open
  mentionBtn.addEventListener("click", () => {
    const before = textarea.value.slice(0, textarea.selectionStart ?? textarea.value.length);
    insert(before && !/\s$/.test(before) ? " @" : "@");
  });

  textarea.addEventListener("keydown", (ev) => {
    if (!mentionList.hidden) {
      const matches = mentionMatches();
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        mentionIndex = (mentionIndex + (ev.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length;
        updateMentions();
        return;
      }
      if (ev.key === "Enter" || ev.key === "Tab") {
        ev.preventDefault();
        pickMention(matches[mentionIndex]);
        return;
      }
      if (ev.key === "Escape") {
        mentionList.hidden = true;
        return;
      }
    }
    if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing && matchMedia("(pointer: fine)").matches) {
      ev.preventDefault();
      form.requestSubmit();
    }
  });

  // ----- emoji and GIF panels -----
  const emojiBtn = document.getElementById("emoji-open");
  const emojiPanel = document.getElementById("emoji-panel");
  const gifBtn = document.getElementById("gif-open");
  const gifPanel = document.getElementById("gif-panel");

  const toggle = (btn, panel, open = panel.hidden) => {
    panel.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
  };

  emojiPanel.addEventListener("mousedown", (ev) => ev.preventDefault());
  emojiBtn.addEventListener("click", () => {
    if (gifPanel) toggle(gifBtn, gifPanel, false);
    toggle(emojiBtn, emojiPanel);
  });
  emojiPanel.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-emoji]");
    if (btn) insert(btn.dataset.emoji);
  });

  const send = async (body) => {
    // Upload the attached pictures first, then post the comment pointing to them.
    const pending = pendingPics.filter((p) => p.eventId === eventId);
    if (pending.length) {
      const lines = [];
      for (const pic of pending) lines.push(await uploadCommentPicture(eventId, token, pic.file));
      body = [body, ...lines].filter(Boolean).join("\n");
    }
    let answer;
    const original = editing && currentComments.find((c) => c.id === editing);
    if (original) {
      // Keep what the text box doesn't show: the quoted message, GIFs and pictures.
      const old = parseComment(original.body);
      body = [
        old.replyTo ? `[reply:${old.replyTo}]` : "",
        body,
        ...old.gifs.map((id) => `[gif:${id}]`),
        ...old.pics.map((p) => `[img:${p.id}:${p.width}x${p.height}]`),
      ]
        .filter(Boolean)
        .join("\n");
      answer = await api(`/parties/${eventId}/comments/${original.id}`, { method: "PATCH", body: { body }, token });
      setEdit(null);
    } else {
      if (editing) setEdit(null); // the comment was deleted meanwhile: post it as new
      if (replyTo) body = `[reply:${replyTo}]\n${body}`;
      answer = await api(`/parties/${eventId}/comments`, { method: "POST", body: { body }, token });
    }
    textarea.value = "";
    setReply(null);
    clearPics();
    toggle(emojiBtn, emojiPanel, false);
    if (gifPanel) toggle(gifBtn, gifPanel, false);
    lastKey = null;
    list.dataset.ready = "";
    drawAnswer(answer);
  };

  if (gifPanel) {
    const grid = document.getElementById("gif-grid");
    const q = document.getElementById("gif-q");
    let searchTimer = null;
    let searchSeq = 0;
    const search = async () => {
      const seq = ++searchSeq;
      grid.innerHTML = `<p class="muted small">${t("Recherche…")}</p>`;
      try {
        const { gifs } = await api(`/parties/${eventId}/gifs?q=${encodeURIComponent(q.value.trim())}`, { token });
        if (seq !== searchSeq) return;
        grid.innerHTML = gifs.length
          ? gifs
              .map(
                (g) =>
                  `<button type="button" data-gif="${esc(g.id)}" title="${esc(g.title)}"><img src="${esc(g.preview)}" alt="${esc(g.title || "GIF")}" loading="lazy" width="${g.width}" height="${g.height}"></button>`,
              )
              .join("")
          : `<p class="muted small">${t("Aucun GIF trouvé.")}</p>`;
      } catch (err) {
        if (seq === searchSeq) grid.innerHTML = `<p class="muted small">${esc(err.message)}</p>`;
      }
    };
    gifBtn.addEventListener("click", () => {
      toggle(emojiBtn, emojiPanel, false);
      toggle(gifBtn, gifPanel);
      if (!gifPanel.hidden) {
        if (!grid.children.length) search();
        if (matchMedia("(pointer: fine)").matches) q.focus();
      }
    });
    q.addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(search, 500);
    });
    q.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        clearTimeout(searchTimer);
        search();
      }
    });
    grid.addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-gif]");
      if (!btn) return;
      // The GIF goes out with whatever is typed, e.g. "@Sam trop bien" + GIF.
      const text = textarea.value.trim();
      withBusy(btn, () => send((text ? text + "\n" : "") + `[gif:${btn.dataset.gif}]`));
    });
  }

  // ----- photos and GIFs from the phone -----
  // Picked with the camera button, pasted, dropped, or (once browsers allow it) sent by the keyboard.
  // They wait as thumbnails above the text box and go out with the next "Envoyer".
  const attachments = document.getElementById("attachments");
  const drawPics = () => {
    const mine = pendingPics.filter((p) => p.eventId === eventId);
    attachments.hidden = !mine.length;
    attachments.innerHTML = mine
      .map((p, i) => `<span class="attachment"><img src="${p.url}" alt=""><button type="button" data-unpick="${i}" aria-label="${esc(t("Retirer"))}">${icon("x")}</button></span>`)
      .join("");
  };
  const clearPics = () => {
    for (const p of pendingPics) URL.revokeObjectURL(p.url);
    pendingPics = [];
    drawPics();
  };
  const addPics = (files) => {
    if (!document.getElementById("pic-open")) return toast(t("Les photos ne sont pas encore activées sur ce site"));
    const images = [...files].filter((f) => f instanceof File && f.type.startsWith("image/"));
    if (!images.length) return toast(t("Ce fichier n'est pas une image"));
    for (const file of images) {
      if (pendingPics.length >= MAX_COMMENT_PICS) {
        toast(t("{n} images maximum par commentaire", { n: MAX_COMMENT_PICS }));
        break;
      }
      pendingPics.push({ eventId, file, url: URL.createObjectURL(file) });
    }
    drawPics();
  };
  if (pendingPics.some((p) => p.eventId !== eventId)) clearPics();
  drawPics();
  attachments.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-unpick]");
    if (!btn) return;
    const [removed] = pendingPics.splice(Number(btn.dataset.unpick), 1);
    URL.revokeObjectURL(removed.url);
    drawPics();
  });
  textarea.addEventListener("media", (ev) => {
    const files = ev.detail.filter((f) => f instanceof File);
    if (files.length) addPics(files);
    else toast(t("Ce clavier n'envoie pas encore d'images à ce site : utilisez le bouton photo"));
  });
  const picBtn = document.getElementById("pic-open");
  const picFile = document.getElementById("pic-file");
  if (picBtn) {
    picBtn.addEventListener("click", () => picFile.click());
    picFile.addEventListener("change", () => {
      addPics(picFile.files);
      picFile.value = "";
    });
  }

  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const body = textarea.value.trim().slice(0, 1000);
    if (!body && !pendingPics.some((p) => p.eventId === eventId)) return;
    withBusy(sendBtn, () => send(body));
  });

  // Used by the live updates (see liveTick) and to keep a draft across redraws.
  return {
    update(payload, guests) {
      for (const g of guests) people.set(g.id, g.name);
      setWindow(payload);
      draw();
      refreshOlder();
    },
    // Same comments, drawn again: the "x min ago" labels move on.
    refresh() {
      draw();
      if (olderComments?.stale) refreshOlder();
    },
    replyTo: () => replyTo,
    editing: () => editing,
    setEdit(id) {
      const comment = currentComments.find((c) => c.id === id);
      if (comment) setEdit(comment);
    },
    setReply(id) {
      const comment = currentComments.find((c) => c.id === id);
      if (comment) setReply(comment);
    },
  };
}

function renderEdit(eventId, data) {
  const { event } = data;
  const identity = getIdentity(eventId);
  app.innerHTML = `
    <nav class="topbar"><a href="/e/${esc(eventId)}" id="back">← ${t("Retour")}</a>${langSwitch()}</nav>
    <form id="edit-form" class="card stack" autocomplete="off">
      <h2>${t("Modifier l'événement")}</h2>
      <label>${t("Titre")} <input name="title" required maxlength="120" value="${esc(event.title)}"></label>
      <div class="row">
        <label>${t("Date")} <input name="date" type="date" required value="${esc(event.date)}"></label>
        <label>${t("Heure")} <input name="time" type="time" value="${esc(event.time)}"></label>
      </div>
      <label>${t("Adresse")} <input name="address" maxlength="300" value="${esc(event.address)}"></label>
      <label>${t("Détails")} <textarea name="description" rows="4" maxlength="2000">${esc(event.description)}</textarea></label>
      ${extraFields(event)}
      <button class="primary" type="submit">${t("Enregistrer")}</button>
    </form>
    ${data.me.isOwner ? `<section class="card danger-zone stack">
      <h2>${t("Supprimer l'événement")}</h2>
      <p class="muted small">${t("L'événement disparaît pour tout le monde : invités, réponses, commentaires et fond. La playlist Spotify, elle, reste sur Spotify. C'est définitif.")}</p>
      <button class="danger" id="delete-event">${icon("trash")} ${t("Supprimer « {title} »", { title: esc(event.title) })}</button>
    </section>` : ""}
  `;
  document.getElementById("delete-event")?.addEventListener("click", (ev) => {
    const others = data.guests.length - 1;
    const warning =
      t("Supprimer « {title} » pour tout le monde ?", { title: event.title }) +
      (others > 0 ? "\n\n" + tn(others, "{n} invité perdra l'accès.", "{n} invités perdront l'accès.") : "") +
      "\n\n" +
      t("Cette action est définitive.");
    if (!confirm(warning)) return;
    withBusy(ev.currentTarget, async () => {
      await api(`/parties/${eventId}`, { method: "DELETE", token: identity.token });
      forgetIdentity(eventId);
      navigate("/mes-evenements");
      toast(t("Événement supprimé"));
    });
  });
  document.getElementById("back").addEventListener("click", (ev) => {
    ev.preventDefault();
    renderSpace(eventId, data);
  });
  const form = document.getElementById("edit-form");
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const body = Object.fromEntries(new FormData(form));
    withBusy(form.querySelector("button"), async () => {
      renderSpace(eventId, await api(`/parties/${eventId}`, { method: "PATCH", body, token: identity.token }));
      toast(t("Enregistré"));
    });
  });
}

function renderMessage(text) {
  setBackground(null, 0);
  applyColor("");
  app.innerHTML = `<nav class="topbar lang-only">${langSwitch()}</nav><section class="card center stack"><div class="hero-icon">${icon("search")}</div><p>${esc(text)}</p><a class="btn primary" href="/">${t("Créer un événement")}</a></section>`;
}

// ---------- privacy note ("/confidentialite") ----------
// The small link at the bottom of the home page, the join screen and "Mes événements"
// (the event page has it next to "Mon lien personnel").
function siteFooter() {
  return `<p class="center small site-footer"><a href="/confidentialite">${t("Confidentialité")}</a></p>`;
}

// What the site is set to do with old events and whether it has a contact address: GET /api/config.
// Asked once per page load; null when the server can't be reached.
let siteConfig;
function loadSiteConfig() {
  siteConfig ??= api("/config").catch(() => {
    siteConfig = undefined; // try again at the next visit of the page
    return null;
  });
  return siteConfig;
}

// EVERY sentence of this page is a factual claim about what the code does. Each one has a
// "CLAIM" comment right above it saying where it was checked: when that code changes, change the
// sentence (and its English and Turkish in i18n.js). One t() per paragraph, so the translation
// check sees each of them.
function renderPrivacy() {
  setBackground(null, 0);
  applyColor("");
  document.title = `${t("Confidentialité")} · Party Invite`;
  const p = (text) => `<p>${text}</p>`;
  const section = (title, paragraphs) => `<section class="card stack privacy-section"><h2>${title}</h2>${paragraphs.join("")}</section>`;

  app.innerHTML = `
    <nav class="topbar">${history.state?.inApp ? `<button type="button" class="link" id="privacy-back">← ${t("Retour")}</button>` : `<a href="/">← ${t("Accueil")}</a>`}${langSwitch()}</nav>
    <header class="hero"><div class="hero-icon">${icon("lock")}</div><h1>${t("Confidentialité")}</h1>
      ${
        // CLAIM intro: no sign-up anywhere (joining = POST /api/parties/:id/join with {name} only; creating = POST /api/parties
        // with hostName); no ad or tracker script (public/index.html loads only /app.js; script-src in public/_headers).
        `<p class="muted">${t("Party Invite sert à organiser une soirée entre proches. Pas de compte, pas d'e-mail, pas de mot de passe, pas de publicité. Voici ce que le site garde, et pourquoi.")}</p>`
      }
    </header>

    ${section(t("Ce que le site enregistre"), [
      // CLAIM stored-guest: tables guests (name, rsvp, plus_ones: migrations 0001, 0011), routes PUT …/rsvp and …/plus-ones in src/index.ts.
      p(t("Le prénom que vous tapez, votre réponse (oui, peut-être, non) et, si vous l'indiquez, les personnes qui viennent avec vous.")),
      // CLAIM stored-posts: tables comments, comment_likes, photos, checklist_items, song_adds; files in the R2 bucket PHOTOS
      // (album photos "<event>/<id>", comment pictures "<event>/c/<id>").
      p(t("Ce que vous publiez : commentaires, réactions, images et photos, ce que vous ajoutez à la liste « Qui apporte quoi ? » et les chansons que vous ajoutez à la playlist.")),
      // CLAIM stored-host: table events (title, date, time, address, description, theme, playlist_url, playlist_note, color),
      // event_backgrounds; spotify_links (account_name, tokens sealed with AES-GCM: seal() in src/index.ts).
      p(t("Si vous organisez : les informations de l'événement (titre, date, heure, adresse, détails, thème, couleurs, image de fond, lien de playlist). Si vous connectez Spotify : le nom de votre compte et l'autorisation d'ajouter des chansons à votre playlist, gardée chiffrée.")),
      // CLAIM purpose: nothing in src/index.ts sends this data anywhere but to the event's guests (fullEvent), to the
      // services listed below, and, as titles, dates and counts only, to the site owner's dashboard (CLAIM see-admin).
      p(t("Tout cela sert à afficher l'événement à ses invités. Le tableau de bord du responsable du site en tire un résumé : voir « Qui voit quoi ».")),
    ])}

    ${section(t("Ce qui reste dans votre navigateur"), [
      // CLAIM browser-key: token = randomId(24) in insertGuest (src/index.ts); kept in localStorage "party-invite:v1" with
      // guestId, name, title, date, time, isHost, notifSeen and lastName (setIdentity in this file); language in
      // "party-invite:lang". These are the only two localStorage keys; no sessionStorage, no IndexedDB
      // (the key of the site owner's dashboard, /admin, stays in a variable: adminKeyHeld).
      p(t("Quand vous créez ou rejoignez un événement, le site tire une clé secrète au hasard et la range dans ce navigateur (stockage local), avec votre prénom, la liste de vos événements et la langue choisie. C'est cette clé qui vous reconnaît.")),
      // CLAIM browser-loss: the server keeps only the hash of the token, so it can't give it back; personalUrl() builds
      // "/e/<id>#k=<token>", openPersonalLink() restores the identity from it.
      p(t("Si vous effacez les données du navigateur ou changez de téléphone, la clé est perdue. Seul votre lien personnel (« Mon lien personnel », en bas de l'événement) permet de retrouver votre place. Gardez-le pour vous : quiconque l'a peut agir à votre place.")),
      // CLAIM cookie: the only setCookie in src/index.ts is STATE_COOKIE "spotify_state" (POST …/spotify/connect, host only):
      // httpOnly, maxAge 900 s, path /api/spotify. Nothing in public/ writes document.cookie.
      p(t("Le site ne dépose qu'un seul cookie : il dure 15 minutes et ne concerne que l'organisateur, au moment où il connecte Spotify. Aucun cookie de suivi.")),
    ])}

    ${section(t("Qui voit quoi"), [
      // CLAIM see-link: the `preview` of GET /api/parties/:id without a token (title, date, time, theme, background_version,
      // color, hostName, going) and GET …/background; the same fields in the link-preview tags (eventTags).
      p(t("Toute personne qui a le lien de l'événement voit son titre, sa date et son heure, son thème, ses couleurs et son image de fond, le prénom de l'organisateur et le nombre de personnes qui viennent.")),
      // CLAIM see-inside: fullEvent() in src/index.ts is only returned to a valid guest token (currentGuest).
      p(t("Une fois entrés avec leur prénom, les invités voient le reste : adresse, détails, invités et réponses, commentaires, photos, listes et chansons.")),
      // CLAIM see-hosts: DELETE …/guests/:guestId (host), DELETE …/comments/:commentId (author or host),
      // DELETE …/photos/:photoId (author or host).
      p(t("Les organisateurs peuvent retirer un invité et supprimer un commentaire ou une photo.")),
      // CLAIM see-images: GET …/photos/:photoId, GET …/comment-images/:imageId and GET …/background take no token;
      // event, photo and picture ids are random (randomId).
      p(t("Les images s'ouvrent par une adresse impossible à deviner, sans autre vérification : une personne à qui l'on transmet cette adresse peut voir l'image.")),
      // CLAIM see-admin: GET /api/admin/dashboard in src/index.ts, off (404) unless the ADMIN_TOKEN secret is set, answers
      // only that key. adminDashboard() in src/admin.ts sends per event: title, date, time, created_at, the latest
      // change, and counts (guests and their answers, comments, photos, songs, list items); for the whole site: rows per
      // table, files and sizes, a few settings. No event id, name, address, description, comment, song, list item,
      // token hash or file key: scripts/smoke-admin.mjs checks it. Shown by renderAdmin() in this file.
      p(t("Le responsable du site peut activer un tableau de bord. Il y voit, pour chaque événement, son titre, sa date, son heure, quand il a été créé et quand il a servi pour la dernière fois, et des nombres : personnes inscrites, réponses, commentaires, photos, chansons, choses à apporter. Ce tableau de bord ne montre ni les prénoms, ni l'adresse, ni les détails, ni les commentaires, ni les photos.")),
    ])}

    ${section(t("Les autres services"), [
      // CLAIM cloudflare: wrangler.jsonc (Worker, D1 database, R2 bucket, "observability": enabled = request logs kept by
      // Cloudflare). NOT IN THE CODE: how long Cloudflare keeps its logs.
      p(t("Cloudflare héberge le site, sa base de données et ses fichiers. Comme tout hébergeur, il reçoit votre adresse IP pour vous répondre et tient des journaux techniques.")),
      // CLAIM analytics: public/_headers ALLOWS Cloudflare Web Analytics (static.cloudflareinsights.com) but nothing in
      // public/ loads it: whether it runs is a setting of the Cloudflare dashboard. Hence "quand elle est activée".
      p(t("La mesure d'audience de Cloudflare, quand elle est activée, compte les visites sans cookie.")),
      // CLAIM fonts: public/index.html (<link> to fonts.googleapis.com) and loadFonts() in this file; font-src fonts.gstatic.com.
      p(t("Les polices d'écriture sont chargées depuis Google Fonts : Google reçoit donc votre adresse IP à l'ouverture du site.")),
      // CLAIM spotify: the <iframe> to open.spotify.com/embed in the music card (only when the event has a playlist link);
      // GET …/spotify/search calls Spotify from the Worker with the host's token and only q/type/limit/market;
      // POST …/spotify/songs adds the track to the host's playlist; covers are <img> from Spotify (song_adds.image).
      // NOT IN THE CODE: what Spotify does inside its player ("peut").
      p(t("Spotify, seulement si l'organisateur ajoute une playlist : le lecteur et les pochettes viennent de Spotify, qui peut déposer ses propres cookies dans son lecteur. Vos recherches de chansons passent par notre serveur : Spotify reçoit le texte cherché, pas votre nom.")),
      // CLAIM giphy: GET …/gifs in src/index.ts sends GIPHY only api_key, limit, rating, lang and q, from the Worker;
      // the pictures are <img> from GIPHY (gifUrl() → media.giphy.com, and the `preview` URLs of the search results).
      p(t("GIPHY, pour les GIF : votre recherche passe par notre serveur, GIPHY reçoit le texte cherché, pas votre nom ni votre adresse IP. Les GIF affichés, eux, sont chargés directement depuis GIPHY, qui voit alors votre adresse IP.")),
      // CLAIM links: plain links, opened only on tap: wa.me (share card), googleCalendarUrl(), mapsUrl() ("Itinéraire").
      p(t("Les boutons WhatsApp, Google Agenda et Itinéraire (Google Maps) n'ouvrent ces services que lorsque vous les touchez.")),
    ])}

    ${section(t("Comment c'est protégé"), [
      // CLAIM hash: insertGuest stores sha256(token) in guests.token_hash; tokenHash() hashes what the browser sends.
      p(t("Le serveur ne garde qu'une empreinte de votre clé (un hachage), pas la clé elle-même.")),
      // CLAIM ip: the only use of the IP is clientIp() → throttle(): key = sha256(ip) cut to 32 characters, in rate_limits;
      // rows older than two hours are deleted by the nightly housekeeping() (src/index.ts, cron in wrangler.jsonc).
      p(t("Le site n'enregistre pas votre adresse IP. Pour freiner les abus, il compte les demandes trop rapprochées à partir d'une empreinte de cette adresse ; ces compteurs sont effacés au plus tard le lendemain.")),
      // CLAIM exif: shrinkPhoto()/encodeJpeg() redraw each photo on a canvas and send the JPEG (album and comments);
      // GIF files are sent as they are.
      p(t("Les photos sont réduites dans votre navigateur avant l'envoi, ce qui retire leurs informations cachées (lieu, appareil). Les GIF sont envoyés tels quels.")),
    ])}

    ${section(t("Combien de temps"), [
      // CLAIM retention: filled in below from GET /api/config (retentionDays, retentionGraceDays), i.e. from the same
      // retentionSetting() the nightly housekeeping uses. See retentionText().
      `<p id="privacy-retention" aria-live="polite">…</p>`,
      // CLAIM backups: NOT IN THE CODE. D1 keeps point-in-time backups ("Time Travel") for up to 30 days.
      p(t("Après une suppression, des sauvegardes techniques de la base chez Cloudflare peuvent encore contenir les données pendant 30 jours au plus.")),
    ])}

    ${section(t("Faire supprimer vos données"), [
      // CLAIM delete-own: DELETE …/comments/:commentId and DELETE …/photos/:photoId accept the author.
      p(t("Vous pouvez supprimer vous-même vos commentaires et vos photos.")),
      // CLAIM delete-guest: DELETE …/guests/:guestId in src/index.ts: the guests row and, by cascade, comments, reactions,
      // song_adds and photos rows; album files and comment pictures are deleted from R2; checklist_items keep the text
      // (added_by/claimed_by SET NULL); the token hash goes to removed_guests until the event is deleted.
      p(t("L'organisateur peut vous retirer de l'événement : votre prénom, votre réponse, vos commentaires, réactions et photos sont effacés. Les chansons ajoutées restent dans sa playlist Spotify, et ce que vous aviez mis dans la liste « Qui apporte quoi ? » reste, sans votre prénom. L'empreinte de votre clé est gardée jusqu'à la suppression de l'événement, pour que ce navigateur ne puisse pas revenir.")),
      // CLAIM delete-event: DELETE /api/parties/:id (creator only) → deleteEvent(): every R2 file under "<event>/", then
      // the events row and every row that references it (ON DELETE CASCADE). The Spotify playlist is not touched.
      p(t("Le créateur de l'événement peut le supprimer : tout est effacé, pour tout le monde. Seule la playlist reste sur Spotify.")),
      // CLAIM ask: there is no "delete me" button for a guest (no such route).
      p(t("Pour faire retirer vos données, demandez à l'organisateur de votre événement.")),
      // CLAIM contact: shown only when the optional CONTACT_EMAIL variable is set (GET /api/config → contactEmail).
      `<p id="privacy-contact" hidden></p>`,
    ])}
  `;

  document.getElementById("privacy-back")?.addEventListener("click", () => history.back());
  loadSiteConfig().then((config) => {
    const retention = document.getElementById("privacy-retention");
    if (!retention) return; // the page was left meanwhile
    retention.textContent = retentionText(config);
    const contact = document.getElementById("privacy-contact");
    if (config?.contactEmail) {
      contact.innerHTML = t("Vous pouvez aussi écrire au responsable du site : {email}", { email: `<a href="mailto:${esc(config.contactEmail)}">${esc(config.contactEmail)}</a>` });
      contact.hidden = false;
    }
  });
}

// The sentence about how long events are kept, from the site's actual setting.
function retentionText(config) {
  // CLAIM retention-unknown: the setting could not be read: say so rather than guess.
  if (!config || !Number.isInteger(config.retentionDays)) return t("La durée de conservation n'a pas pu être chargée. Réessayez plus tard.");
  // CLAIM retention-on: housekeeping() → deleteOldEvents() in src/index.ts, rule eventIsDue() in src/housekeeping.ts.
  if (config.retentionDays > 0) {
    return t("Un événement et tout son contenu sont supprimés automatiquement une fois passés {n} jours après sa date (mais jamais moins de {grace} jours après sa création ou sa dernière modification par un organisateur). Son créateur peut le supprimer avant.", {
      n: config.retentionDays,
      grace: config.retentionGraceDays,
    });
  }
  // CLAIM retention-off: RETENTION_DAYS unset → housekeeping() deletes no event.
  return t("Un événement et tout son contenu restent en ligne jusqu'à ce que son créateur le supprime : il n'y a pas de suppression automatique pour l'instant.");
}

// ---------- the site owner's dashboard ("/admin") ----------
// For whoever holds the Worker's ADMIN_TOKEN secret: the events (title, date, counts) and how much
// of what the site stores (GET /api/admin/dashboard; src/admin.ts says what never goes out).
// Not linked from anywhere. The key is typed into a password field, so a password manager can
// keep it, and is held in this variable only: never in storage, gone when the page is reloaded.
let adminKeyHeld = "";
const onAdminPage = () => /^\/admin\/?$/.test(location.pathname);
const adminTopbar = () => `<nav class="topbar"><a href="/">← ${t("Accueil")}</a>${langSwitch()}</nav>`;

// "1,2 Mo": decimal units.
function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  const num = (v) => v.toLocaleString(locale(), { maximumFractionDigits: v < 10 ? 1 : 0 });
  if (n < 1e3) return t("{n} o", { n: num(n) });
  if (n < 1e6) return t("{n} Ko", { n: num(n / 1e3) });
  if (n < 1e9) return t("{n} Mo", { n: num(n / 1e6) });
  return t("{n} Go", { n: num(n / 1e9) });
}

async function renderAdmin() {
  setBackground(null, 0);
  applyColor("");
  document.title = `${t("Tableau de bord")} · Party Invite`;
  app.innerHTML = `${adminTopbar()}<p class="muted center" aria-busy="true">…</p>`;
  const data = await loadAdmin();
  if (data) drawAdmin(data);
}

// The report, or nothing after having shown why not: the "not found" page while the dashboard is
// off (the API answers 404), the key form otherwise.
async function loadAdmin() {
  try {
    const data = await api("/admin/dashboard", { token: adminKeyHeld || undefined });
    return onAdminPage() ? data : null;
  } catch (err) {
    if (!onAdminPage()) return null;
    if (err.status === 404) renderMessage(t("Cette page n'existe pas."));
    else {
      const asked = !!adminKeyHeld; // without a key the 401 only says "a key is needed": nothing to show
      if (err.status === 401) adminKeyHeld = "";
      drawAdminLogin(asked || err.status !== 401 ? err.message : "");
    }
    return null;
  }
}

function drawAdminLogin(message = "") {
  app.innerHTML = `
    ${adminTopbar()}
    <header class="hero"><div class="hero-icon">${icon("lock")}</div><h1>${t("Tableau de bord")}</h1>
      <p class="muted">${t("Réservé au responsable du site.")}</p></header>
    <form class="card stack" id="admin-login">
      <input type="text" name="username" autocomplete="username" value="admin" hidden>
      <label>${t("Clé d'administration")}<input type="password" name="key" autocomplete="current-password" required maxlength="200"></label>
      <p class="small admin-error" role="alert"${message ? "" : " hidden"}>${esc(message)}</p>
      <button class="primary">${t("Ouvrir le tableau de bord")}</button>
    </form>`;
  const form = document.getElementById("admin-login");
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    adminKeyHeld = form.elements.key.value.trim();
    if (adminKeyHeld) renderAdmin();
  });
  form.elements.key.focus();
}

function drawAdmin(data) {
  const nb = (n) => (Number(n) || 0).toLocaleString(locale());
  const rows = Object.fromEntries(data.tables.map((table) => [table.name, table.rows]));
  const kpi = (label, value) => `<div class="kpi"><span class="kpi-value">${nb(value)}</span><span class="kpi-label">${label}</span></div>`;

  // One event: its title, when it is, and counts. Nothing else comes from the server.
  const eventLine = (e, past) => {
    const answers = [e.going && t("{n} oui", { n: nb(e.going) }), e.maybe && t("{n} peut-être", { n: nb(e.maybe) }), e.notGoing && t("{n} non", { n: nb(e.notGoing) })].filter(Boolean);
    const more = [
      e.comments && tn(e.comments, "{n} commentaire", "{n} commentaires"),
      e.photos && tn(e.photos, "{n} photo", "{n} photos"),
      e.songs && tn(e.songs, "{n} chanson", "{n} chansons"),
      e.items && tn(e.items, "{n} chose à apporter", "{n} choses à apporter"),
    ].filter(Boolean);
    const when = past ? "" : ` · ${esc(countdown(e.date))}`;
    const said = answers.length ? ` (${answers.join(", ")})` : "";
    return `<li${past ? ' class="past"' : ""}>
      <strong>${esc(e.title || t("Événement sans titre"))}</strong>
      <span class="muted small">${esc(formatWhen(e.date, e.time))}${when}</span>
      <span class="small">${icon("users")} ${tn(e.guests, "{n} personne", "{n} personnes")}${said}</span>
      ${more.length ? `<span class="muted small">${more.join(" · ")}</span>` : ""}
      <span class="muted small">${t("Dernière activité : {when}", { when: esc(formatAgo(e.lastActivity)) })}</span>
    </li>`;
  };
  const eventList = (title, list, total, empty, past = false) => `<section class="card stack">
      <h2>${title} <span class="count">${nb(total)}</span></h2>
      ${list.length ? `<ul class="admin-events">${list.map((e) => eventLine(e, past)).join("")}</ul>` : `<p class="muted small">${empty}</p>`}
      ${total > list.length ? `<p class="muted small">${tn(total - list.length, "… et {n} autre.", "… et {n} autres.")}</p>` : ""}
    </section>`;

  const ACTIVITY = {
    events: t("Événements créés"),
    guests: t("Personnes inscrites"),
    comments: t("Commentaires"),
    reactions: t("Réactions"),
    photos: t("Photos"),
    songs: t("Chansons ajoutées"),
    items: t("Choses à apporter"),
  };
  // What each table of the database holds, in the order shown. A table this page doesn't know
  // (added by a later migration) still shows, with its row count, after these.
  const TABLES = {
    events: t("Les événements : titre, date, heure, adresse, détails, thème, couleurs, lien de playlist, réglages."),
    guests: t("Les personnes de chaque événement : prénom, réponse, accompagnants, empreinte de leur clé."),
    comments: t("Les commentaires."),
    comment_likes: t("Les réactions aux commentaires."),
    photos: t("La liste des photos de l'album : qui a publié quoi (les fichiers sont comptés plus bas)."),
    song_adds: t("Les chansons ajoutées à la playlist depuis le site."),
    checklist_items: t("La liste « Qui apporte quoi ? »."),
    event_backgrounds: t("Les images de fond des événements."),
    spotify_links: t("Les connexions Spotify des organisateurs : nom du compte, autorisations chiffrées."),
    guest_aliases: t("Les empreintes de clé des doublons fusionnés, pour qu'ils ouvrent la bonne personne."),
    removed_guests: t("Les empreintes de clé des personnes retirées, pour qu'elles ne reviennent pas."),
    event_revs: t("Le numéro de version de chaque événement, pour les mises à jour en direct."),
    rate_limits: t("Les compteurs anti-abus et les tickets de calendrier, effacés au plus tard le lendemain."),
    spotify_states: t("Les connexions Spotify en cours, valables 15 minutes."),
  };
  const known = Object.keys(TABLES).filter((name) => name in rows);
  const unknown = data.tables.map((table) => table.name).filter((name) => !(name in TABLES));
  const tableRow = (name) => `<tr><td><code>${esc(name)}</code><span class="muted small">${TABLES[name] || t("Pas encore décrite ici.")}</span></td><td class="num">${nb(rows[name])}</td></tr>`;

  const files = data.files;
  const fileRow = (label, entry) => `<tr><td>${label}</td><td class="num">${nb(entry.count)}</td><td class="num">${formatBytes(entry.bytes)}</td></tr>`;
  const onOff = (on) => (on ? t("Oui") : t("Non"));
  const setting = (label, value) => `<tr><td>${label}</td><td class="num">${value}</td></tr>`;
  const updated = new Date(data.generatedAt).toLocaleTimeString(locale(), { hour: "numeric", minute: "2-digit" });

  app.innerHTML = `
    ${adminTopbar()}
    <header class="hero"><div class="hero-icon">${icon("list")}</div><h1>${t("Tableau de bord")}</h1>
      <p class="muted small">${t("Mis à jour à {time}", { time: esc(updated) })}</p>
      <p class="admin-actions"><button type="button" id="admin-refresh">${t("Actualiser")}</button><button type="button" id="admin-lock">${icon("lock")} ${t("Verrouiller")}</button></p>
    </header>

    <section class="kpis" aria-label="${esc(t("En chiffres"))}">
      ${kpi(t("Aujourd'hui"), data.events.today)}
      ${kpi(t("À venir"), data.events.upcoming)}
      ${kpi(t("Passés"), data.events.past)}
      ${kpi(t("Personnes"), rows.guests)}
      ${kpi(t("Commentaires"), rows.comments)}
      ${kpi(t("Photos"), rows.photos)}
    </section>

    ${eventList(`${icon("party")} ${t("Aujourd'hui et à venir")}`, data.upcoming, data.events.today + data.events.upcoming, t("Aucun événement à venir."))}
    ${eventList(`${icon("calendar")} ${t("Événements passés")}`, data.past, data.events.past, t("Aucun événement passé."), true)}

    <section class="card stack">
      <h2>${icon("sparkles")} ${t("Activité récente")}</h2>
      <table class="admin-table">
        <thead><tr><th>${t("Ajouts")}</th><th class="num">${t("24 h")}</th><th class="num">${t("7 jours")}</th><th class="num">${t("30 jours")}</th></tr></thead>
        <tbody>${data.activity.map((a) => `<tr><td>${ACTIVITY[a.kind] || esc(a.kind)}</td><td class="num">${nb(a.day)}</td><td class="num">${nb(a.week)}</td><td class="num">${nb(a.month)}</td></tr>`).join("")}</tbody>
      </table>
    </section>

    <section class="card stack">
      <h2>${icon("lock")} ${t("Données enregistrées")}</h2>
      <table class="admin-table">
        <thead><tr><th>${t("Table de la base")}</th><th class="num">${t("Lignes")}</th></tr></thead>
        <tbody>${[...known, ...unknown].map(tableRow).join("")}</tbody>
      </table>
      <table class="admin-table">
        <thead><tr><th>${t("Fichiers")}</th><th class="num">${t("Nombre")}</th><th class="num">${t("Taille")}</th></tr></thead>
        <tbody>
          ${files ? fileRow(t("Photos de l'album"), files.kinds.photo) + fileRow(t("Miniatures de l'album"), files.kinds.thumb) + fileRow(t("Images des commentaires"), files.kinds.commentPicture) : ""}
          ${files?.kinds.other.count ? fileRow(t("Autres fichiers"), files.kinds.other) : ""}
          ${fileRow(t("Images de fond (dans la base)"), data.backgrounds)}
        </tbody>
      </table>
      ${files ? "" : `<p class="muted small">${t("Le stockage des photos n'est pas activé sur ce site.")}</p>`}
      ${files?.truncated ? `<p class="muted small">${t("Il y a plus de fichiers : seuls les {n} premiers sont comptés.", { n: nb(files.counted) })}</p>` : ""}
      ${data.databaseBytes === null ? "" : `<p class="small">${t("Taille de la base de données : {size}", { size: formatBytes(data.databaseBytes) })}</p>`}
    </section>

    <section class="card stack">
      <h2>${icon("info")} ${t("Réglages du site")}</h2>
      <table class="admin-table"><tbody>
        ${setting(t("Suppression automatique des anciens événements"), data.settings.retentionDays ? tn(data.settings.retentionDays, "{n} jour après leur date", "{n} jours après leur date") : t("Non"))}
        ${setting(t("Chansons ajoutées depuis le site (Spotify)"), onOff(data.settings.spotify))}
        ${setting(t("GIF dans les commentaires"), onOff(data.settings.gifs))}
        ${setting(t("Photos (album et commentaires)"), onOff(data.settings.photos))}
        ${setting(t("Adresse de contact sur la page Confidentialité"), onOff(data.settings.contact))}
      </tbody></table>
    </section>

    <p class="center small muted admin-note">${t(`Ce tableau de bord ne montre ni prénoms, ni adresses, ni commentaires, ni photos. Voir <a href="/confidentialite">Confidentialité</a>.`)}</p>
  `;

  document.getElementById("admin-lock").addEventListener("click", () => {
    adminKeyHeld = "";
    drawAdminLogin();
  });
  const refresh = document.getElementById("admin-refresh");
  refresh.addEventListener("click", async () => {
    refresh.disabled = true;
    const y = window.scrollY;
    const fresh = await loadAdmin(); // on a refusal it has already drawn the key form
    if (!fresh) return;
    drawAdmin(fresh);
    window.scrollTo(0, y);
  });
}

// ---------- router ----------

function route() {
  stopLiveUpdates();
  const match = location.pathname.match(/^\/e\/([A-Za-z0-9_-]+)\/?$/);
  window.scrollTo(0, 0);
  if (match) {
    const linkToken = takePersonalToken();
    spotifyRedirectNotice();
    renderEvent(match[1], linkToken);
  } else if (/^\/mes-evenements\/?$/.test(location.pathname)) renderMine();
  else if (/^\/confidentialite\/?$/.test(location.pathname)) renderPrivacy();
  else if (onAdminPage()) renderAdmin();
  else renderHome();
}

document.addEventListener("click", (ev) => {
  const a = ev.target.closest("a[href^='/']");
  if (!a || a.target || ev.metaKey || ev.ctrlKey) return;
  ev.preventDefault();
  navigate(a.getAttribute("href"));
});
// Big titles (the event name) shrink so their longest word fits the card: a single long word
// like "Frenchification" can't wrap, and some fonts or phone text-size settings make it too wide.
// CSS breaks the word as a last resort (overflow-wrap), so turn that off while measuring.
const MIN_TITLE_PX = 20;
function fitTitles() {
  for (const h of document.querySelectorAll(".event-hero h1, .hero h1")) {
    h.style.fontSize = "";
    h.style.overflowWrap = "normal";
    const avail = h.getBoundingClientRect().width;
    // At min-content width the heading is as wide as its longest word, measured to the subpixel.
    h.style.width = "min-content";
    h.style.maxWidth = "none";
    // Width isn't exactly proportional to size (variable fonts adapt their shape), so re-check a few times.
    for (let i = 0; i < 8 && avail; i++) {
      const needed = h.getBoundingClientRect().width;
      if (needed <= avail - 1) break;
      const size = parseFloat(getComputedStyle(h).fontSize);
      if (size <= MIN_TITLE_PX) break;
      const next = Math.min(size - 0.5, (size * (avail - 2)) / needed);
      h.style.fontSize = `${Math.max(MIN_TITLE_PX, Math.floor(next * 10) / 10)}px`;
    }
    h.style.width = h.style.maxWidth = h.style.overflowWrap = "";
  }
}
let fitQueued = false;
function queueFitTitles() {
  if (fitQueued) return;
  fitQueued = true;
  requestAnimationFrame(() => {
    fitQueued = false;
    fitTitles();
  });
}
new MutationObserver(queueFitTitles).observe(app, { childList: true, subtree: true, characterData: true });
new MutationObserver(queueFitTitles).observe(document.head, { childList: true, subtree: true, characterData: true }); // card fonts
window.addEventListener("resize", queueFitTitles);
document.fonts?.addEventListener?.("loadingdone", queueFitTitles);

if (!MOVING) {
  window.addEventListener("popstate", route);
  route();
}
