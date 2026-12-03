import { Hono, type Context } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { buildIcs, icsFileName } from "./ics";
import { adminDashboard, adminKey, sameText } from "./admin";
import { RETENTION_BATCH, RETENTION_GRACE_DAYS, RETENTION_PREVIEW_DAYS, commentImageIds, daysBefore, eventIsDue, orphanCommentImages, retentionSetting } from "./housekeeping";

type Env = {
  DB: D1Database;
  ASSETS: Fetcher;
  // Spotify app credentials (Worker secrets). Without them the in-app "add a song" feature is off.
  SPOTIFY_CLIENT_ID?: string;
  SPOTIFY_CLIENT_SECRET?: string;
  // Overridable for local tests against a fake Spotify (scripts/fake-spotify.mjs).
  SPOTIFY_API_URL?: string;
  SPOTIFY_ACCOUNTS_URL?: string;
  // GIPHY API key (Worker secret). Without it the GIF button in comments is hidden.
  GIPHY_API_KEY?: string;
  // Overridable for local tests against a fake GIPHY.
  GIPHY_API_URL?: string;
  // R2 bucket for the photo album. Without it (or before migration 0009) the album is off.
  PHOTOS?: R2Bucket;
  // Automatic deletion of old events, in days after the event's date. Unset, empty, 0 or anything
  // retentionSetting (src/housekeeping.ts) refuses = OFF. See `housekeeping` below.
  RETENTION_DAYS?: string | number;
  // Optional contact address shown on the privacy page. Nothing is shown without it.
  CONTACT_EMAIL?: string;
  // Key of the site owner's dashboard (Worker secret, at least 20 characters). Without it the
  // dashboard is off: GET /api/admin/dashboard answers 404. See src/admin.ts.
  ADMIN_TOKEN?: string;
};
type App = { Bindings: Env };

type EventRow = {
  id: string;
  title: string;
  description: string;
  date: string;
  time: string;
  address: string;
  theme: string;
  playlist_url: string;
  playlist_note: string;
  background_version?: number; // 0 or missing = no background picture
  color?: string; // '' or missing = default colors
};
type GuestRow = {
  id: string;
  event_id: string;
  name: string;
  is_host: number;
  rsvp: Rsvp | null;
  created_at: string;
  plus_ones?: string; // JSON array of names; missing before migration 0011
};
type Rsvp = "going" | "maybe" | "not_going";
type CommentRow = { id: string; guest_id: string; name: string; body: string; created_at: string; edited_at?: string; seq: number };

const GUESTS_PER_EVENT = 500;
const RSVPS: Rsvp[] = ["going", "maybe", "not_going"];
const LIMITS = { title: 120, description: 2000, address: 300, name: 40, theme: 200, url: 500, note: 300, comment: 1000, item: 80 };
const EVENT_COLS = "id, title, description, date, time, address, theme, playlist_url, playlist_note";

const app = new Hono<App>().basePath("/api");

// ---------- helpers ----------

// URL-safe random id. 16 bytes = 128 bits, so event links can't be guessed.
function randomId(bytes = 16): string {
  const buf = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...buf)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// `message` is French (the default), `en` the English shown when the app sends `X-Lang: en`,
// `tr` the Turkish for `X-Lang: tr`. A missing translation falls back to the French.
class HttpError extends Error {
  constructor(
    public status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 429 | 502 | 503,
    message: string,
    public en?: string,
    public tr?: string,
  ) {
    super(message);
  }
}

// The language the app asked for (`X-Lang` header): French unless it says "en" or "tr".
const langOf = (c: Context<App>) => {
  const lang = c.req.header("X-Lang");
  return lang === "en" || lang === "tr" ? lang : "fr";
};
// The text in the language the app asked for, French when there is no translation.
const say = (c: Context<App>, fr: string, en?: string, tr?: string) => ({ fr, en, tr })[langOf(c)] ?? fr;

// Field names as guests see them, for error messages: [French, English, Turkish].
const LABELS: Record<string, [string, string, string]> = {
  title: ["Titre", "Title", "Başlık"],
  description: ["Détails", "Details", "Ayrıntılar"],
  date: ["Date", "Date", "Tarih"],
  time: ["Heure", "Time", "Saat"],
  address: ["Adresse", "Address", "Adres"],
  name: ["Prénom", "Name", "Ad"],
  hostName: ["Votre prénom", "Your name", "Adınız"],
  theme: ["Thème", "Theme", "Tema"],
  playlist_url: ["Lien de la playlist", "Playlist link", "Çalma listesi bağlantısı"],
  playlist_note: ["Message de la playlist", "Playlist message", "Çalma listesi mesajı"],
  body: ["Commentaire", "Comment", "Yorum"],
  text: ["Chose à apporter", "Thing to bring", "Getirilecek şey"],
};
const label = (field: string) => `Le champ « ${LABELS[field]?.[0] ?? field} »`;
const labelEn = (field: string) => `“${LABELS[field]?.[1] ?? field}”`;
const labelTr = (field: string) => `“${LABELS[field]?.[2] ?? field}” alanı`;

function str(value: unknown, field: string, max: number, required = false): string {
  const s = typeof value === "string" ? value.trim() : "";
  if (required && !s) throw new HttpError(400, `${label(field)} est obligatoire`, `${labelEn(field)} is required`, `${labelTr(field)} zorunlu`);
  if (s.length > max) throw new HttpError(400, `${label(field)} est trop long (max ${max} caractères)`, `${labelEn(field)} is too long (max ${max} characters)`, `${labelTr(field)} çok uzun (en fazla ${max} karakter)`);
  return s;
}

function dateStr(value: unknown): string {
  const s = str(value, "date", 10, true);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new HttpError(400, "La date doit être au format AAAA-MM-JJ", "Date must be in YYYY-MM-DD format", "Tarih YYYY-AA-GG biçiminde olmalı");
  return s;
}

function timeStr(value: unknown): string {
  const s = str(value, "time", 5);
  if (s && !/^\d{2}:\d{2}$/.test(s)) throw new HttpError(400, "L'heure doit être au format HH:MM", "Time must be in HH:MM format", "Saat SS:DD biçiminde olmalı");
  return s;
}

// Optional link (e.g. a Spotify playlist). Only http(s), so it is safe to put in an href.
function urlStr(value: unknown, field: string): string {
  const s = str(value, field, LIMITS.url);
  if (!s) return "";
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    throw new HttpError(400, `${label(field)} doit être un lien commençant par https://`, `${labelEn(field)} must be a link starting with https://`, `${labelTr(field)} https:// ile başlayan bir bağlantı olmalı`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new HttpError(400, `${label(field)} doit être un lien commençant par https://`, `${labelEn(field)} must be a link starting with https://`, `${labelTr(field)} https:// ile başlayan bir bağlantı olmalı`);
  return url.toString();
}

// Tables the Worker creates itself the first time it needs them, so these safety features
// don't depend on a migration having been applied (migration 0012 creates the same tables).
const RATE_LIMITS_DDL =
  "CREATE TABLE IF NOT EXISTS rate_limits (key TEXT NOT NULL, bucket INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (key, bucket))";
const REMOVED_GUESTS_DDL =
  "CREATE TABLE IF NOT EXISTS removed_guests (token_hash TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE, created_at TEXT NOT NULL DEFAULT (datetime('now')))";

// What may happen how often: [max, per seconds]. "who" is an IP for anonymous calls, a guest id otherwise.
const RATES = {
  create: [10, 60], // new events, per IP
  join: [30, 60], // joining, per IP
  search: [20, 60], // GIF and Spotify searches, per guest
  upload: [20, 60], // pictures in comments, per guest
  calendar: [20, 60], // "add to calendar" files, per guest
  item: [30, 60], // things added to the "who brings what" list, per guest
  giphy: [80, 3600], // calls to GIPHY for the whole site (its free key allows about 100 an hour)
  admin: [20, 60], // keys tried on the site owner's dashboard, right or wrong, per IP
} as const;

// Counts this call in a fixed time window (table rate_limits) and refuses it over the limit.
async function throttle(c: Context<App>, what: keyof typeof RATES, who: string, message = "Trop de demandes d'un coup. Réessayez dans une minute.", en = "Too many requests at once. Try again in a minute.", tr = "Bir anda çok fazla istek geldi. Bir dakika sonra tekrar deneyin.") {
  const [max, seconds] = RATES[what];
  const db = c.env.DB;
  const bucket = Math.floor(Date.now() / 1000 / seconds) * seconds; // start of the window, unix seconds
  const key = `${what}:${(await sha256(who)).slice(0, 32)}`; // hashed: no IP address is stored
  const count = () =>
    db
      .prepare("INSERT INTO rate_limits (key, bucket, count) VALUES (?, ?, 1) ON CONFLICT (key, bucket) DO UPDATE SET count = count + 1 RETURNING count")
      .bind(key, bucket)
      .first<{ count: number }>();
  let row: { count: number } | null;
  try {
    row = await count();
  } catch (err) {
    if (!String(err).includes("no such table")) throw err;
    await db.prepare(RATE_LIMITS_DDL).run();
    row = await count();
  }
  // Now and then, forget windows that ended over two hours ago.
  if (row?.count === 1 && Math.random() < 0.05) c.executionCtx.waitUntil(db.prepare("DELETE FROM rate_limits WHERE bucket < ?").bind(bucket - 7200).run());
  if ((row?.count ?? 0) > max) throw new HttpError(429, message, en, tr);
}
const clientIp = (c: Context<App>) => c.req.header("CF-Connecting-IP") || "local";

async function body(c: Context<App>): Promise<Record<string, unknown>> {
  try {
    const json = await c.req.json();
    return json && typeof json === "object" ? json : {};
  } catch {
    throw new HttpError(400, "Requête invalide", "Invalid request", "Geçersiz istek");
  }
}

async function getEvent(db: D1Database, id: string): Promise<EventRow> {
  const row = await db
    .prepare(`SELECT ${EVENT_COLS}, MAX(background_version, 0) AS background_version, color FROM events WHERE id = ?`)
    .bind(id)
    .first<EventRow>();
  if (!row) throw new HttpError(404, "Événement introuvable", "Event not found", "Etkinlik bulunamadı");
  return row;
}

// The guest token travels as a Bearer header; returns null when missing or not
// a guest of this event.
async function tokenHash(c: Context<App>): Promise<string | null> {
  const auth = c.req.header("Authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  return token ? sha256(token) : null;
}

// Did a host remove the guest this token belonged to?
async function wasRemoved(c: Context<App>, eventId: string): Promise<boolean> {
  const hash = await tokenHash(c);
  if (!hash) return false;
  try {
    return !!(await c.env.DB.prepare("SELECT 1 FROM removed_guests WHERE token_hash = ? AND event_id = ?").bind(hash, eventId).first());
  } catch (err) {
    if (String(err).includes("no such table")) return false;
    throw err;
  }
}

// The event's owner: its creator, i.e. the oldest host. Co-hosts can't remove or demote
// them, and only they can delete the event.
async function ownerId(db: D1Database, eventId: string): Promise<string | null> {
  const row = await db.prepare("SELECT id FROM guests WHERE event_id = ? AND is_host = 1 ORDER BY rowid LIMIT 1").bind(eventId).first<{ id: string }>();
  return row?.id ?? null;
}

async function currentGuest(c: Context<App>, eventId: string): Promise<GuestRow | null> {
  const hash = await tokenHash(c);
  if (!hash) return null;
  const guest = await c.env.DB.prepare(
    "SELECT id, event_id, name, is_host, rsvp, created_at FROM guests WHERE token_hash = ? AND event_id = ?",
  )
    .bind(hash, eventId)
    .first<GuestRow>();
  if (guest) return guest;
  // A token of a duplicate the host merged away now opens the guest it was merged into.
  try {
    return await c.env.DB.prepare(
      `SELECT g.id, g.event_id, g.name, g.is_host, g.rsvp, g.created_at
       FROM guest_aliases a JOIN guests g ON g.id = a.guest_id WHERE a.token_hash = ? AND g.event_id = ?`,
    )
      .bind(hash, eventId)
      .first<GuestRow>();
  } catch (err) {
    if (String(err).includes("no such table")) return null; // before migration 0008
    throw err;
  }
}

async function hasTable(db: D1Database, name: string): Promise<boolean> {
  return !!(await db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").bind(name).first());
}

const hasAliases = (db: D1Database) => hasTable(db, "guest_aliases");

async function requireGuest(c: Context<App>, eventId: string): Promise<GuestRow> {
  const guest = await currentGuest(c, eventId);
  if (!guest) throw new HttpError(401, "Rejoignez d'abord l'événement", "Join the event first", "Önce etkinliğe katılın");
  return guest;
}

async function insertGuest(db: D1Database, eventId: string, name: string, isHost: boolean) {
  const id = randomId(9);
  const token = randomId(24);
  return {
    stmt: db
      .prepare("INSERT INTO guests (id, event_id, name, token_hash, is_host) VALUES (?, ?, ?, ?, ?)")
      .bind(id, eventId, name, await sha256(token), isHost ? 1 : 0),
    guest: { id, token },
  };
}

type Like = { guestId: string; name: string; at: string; emoji: string };

function publicComment(c: CommentRow, likes: Like[] = [], pinned = false) {
  return { id: c.id, seq: c.seq, guestId: c.guest_id, name: c.name, body: c.body, createdAt: c.created_at, editedAt: c.edited_at || "", pinned, likes };
}

// Who liked which comment of an event, oldest first. Returns nothing if the
// comment_likes table isn't there yet (code deployed before migration 0006).
async function listLikes(db: D1Database, eventId: string): Promise<Map<string, Like[]>> {
  const byComment = new Map<string, Like[]>();
  try {
    const { results } = await db
      .prepare(
        `SELECT l.comment_id, l.guest_id, g.name, l.created_at, l.emoji
         FROM comment_likes l
         JOIN comments c ON c.id = l.comment_id
         JOIN guests g ON g.id = l.guest_id
         WHERE c.event_id = ? ORDER BY l.created_at`,
      )
      .bind(eventId)
      .all<{ comment_id: string; guest_id: string; name: string; created_at: string; emoji: string }>();
    for (const r of results) {
      const list = byComment.get(r.comment_id) || [];
      list.push({ guestId: r.guest_id, name: r.name, at: r.created_at, emoji: r.emoji || "❤️" });
      byComment.set(r.comment_id, list);
    }
  } catch (err) {
    if (!String(err).includes("no such table")) throw err;
  }
  return byComment;
}

// A page of comments, oldest first: the latest COMMENTS_PAGE by default, or the `limit` ones
// right before the cursor `before`. Names come from the guests table so renames show up.
// The order and the cursor are the comment's rowid, sent as `seq`: it only goes up, and a
// deleted comment leaves its place empty, so a cursor stays good whatever is deleted meanwhile.
// A reply ("[reply:ID]" first line) is a comment like any other: it counts in the page.
//   comments      the page
//   commentsMore  true when older comments exist before this page (one row more is read to know)
//   commentRefs   comments this page points to that are not in it: the pinned one, and the
//                 messages its replies quote. Same shape; the app shows them as the pinned
//                 banner and as quotes, not in the list.
const COMMENTS_PAGE = 200;
const replyTarget = (body: string) => /^\[reply:([A-Za-z0-9_-]{1,40})\][ \t\r]*(\n|$)/.exec(body)?.[1] || "";

async function listComments(db: D1Database, eventId: string, before: number | null = null, limit = COMMENTS_PAGE) {
  // edited_at and pinned_comment_id come with migration 0010; work without them too.
  const select = (cols: string) =>
    `SELECT c.id, c.guest_id, g.name, c.body, c.created_at${cols}, c.rowid AS seq
     FROM comments c JOIN guests g ON g.id = c.guest_id WHERE c.event_id = ?1`;
  const page = (cols: string) =>
    db
      .prepare(`${select(cols)} AND (?2 IS NULL OR c.rowid < ?2) ORDER BY c.rowid DESC LIMIT ?3`)
      .bind(eventId, before, limit + 1)
      .all<CommentRow>();
  let edited = ", c.edited_at";
  let rows: CommentRow[];
  let pinnedId = "";
  try {
    rows = (await page(edited)).results;
    pinnedId = (await db.prepare("SELECT pinned_comment_id FROM events WHERE id = ?").bind(eventId).first<{ pinned_comment_id: string }>())?.pinned_comment_id || "";
  } catch (err) {
    if (!/no such column/.test(String(err))) throw err;
    edited = "";
    rows = (await page(edited)).results;
  }
  const commentsMore = rows.length > limit;
  const results = rows.slice(0, limit).reverse();
  const inPage = new Set(results.map((c) => c.id));
  const wanted = [...new Set([pinnedId, ...results.map((c) => replyTarget(c.body))])].filter((id) => id && !inPage.has(id));
  const refs = wanted.length
    ? (await db.prepare(`${select(edited)} AND c.id IN (SELECT value FROM json_each(?2)) ORDER BY c.rowid`).bind(eventId, JSON.stringify(wanted)).all<CommentRow>()).results
    : [];
  const likes = await listLikes(db, eventId);
  const pub = (c: CommentRow) => publicComment(c, likes.get(c.id), c.id === pinnedId);
  return { comments: results.map(pub), commentsMore, commentRefs: refs.map(pub) };
}

function publicGuest(g: GuestRow, owner: string | null = null) {
  return { id: g.id, name: g.name, isHost: g.is_host === 1, isOwner: g.id === owner, rsvp: g.rsvp, plusOnes: parsePlusOnes(g.plus_ones) };
}

// ---------- plus-ones ----------
// A guest can bring companions, named or not. They are stored on the guest as a JSON
// array of names ("" = no name given) and count only while the guest answered going/maybe.
const PLUS_ONES_CAP = 10; // per guest; also what the host's "no limit" means
const PLUS_ONES_DEFAULT = PLUS_ONES_CAP;

function parsePlusOnes(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.filter((n) => typeof n === "string").slice(0, PLUS_ONES_CAP) : [];
  } catch {
    return [];
  }
}

const noColumn = (err: unknown) => /no such column/.test(String(err));

// SQL for "people coming": each going guest plus their companions. Falls back to a plain
// count when migration 0011 isn't applied yet, so the code can ship before the migration.
const GOING_SQL = (where: string) =>
  `(SELECT COALESCE(SUM(1 + json_array_length(plus_ones)), 0) FROM guests WHERE ${where} AND rsvp = 'going')`;
const GOING_SQL_OLD = (where: string) => `(SELECT COUNT(*) FROM guests WHERE ${where} AND rsvp = 'going')`;

async function withPlusOnesFallback<T>(run: (going: (where: string) => string) => Promise<T>): Promise<T> {
  try {
    return await run(GOING_SQL);
  } catch (err) {
    if (noColumn(err)) return run(GOING_SQL_OLD);
    throw err;
  }
}

// The host's setting; null when the migration isn't there (feature hidden).
async function plusOnesMax(db: D1Database, eventId: string): Promise<number | null> {
  try {
    const row = await db.prepare("SELECT plus_ones_max FROM events WHERE id = ?").bind(eventId).first<{ plus_ones_max: number }>();
    return row ? Math.max(0, Math.min(PLUS_ONES_CAP, row.plus_ones_max ?? PLUS_ONES_DEFAULT)) : PLUS_ONES_DEFAULT;
  } catch (err) {
    if (noColumn(err)) return null;
    throw err;
  }
}

// ---------- closing the event to new guests ----------
// Host setting events.join_locked (migration 0013): 1 = the shared link lets nobody new in.
// The column may not be there yet: reads then say "not locked", and the first write adds it.
const JOIN_LOCKED_DDL = "ALTER TABLE events ADD COLUMN join_locked INTEGER NOT NULL DEFAULT 0";

async function joinLocked(db: D1Database, eventId: string): Promise<boolean> {
  try {
    return (await db.prepare("SELECT join_locked FROM events WHERE id = ?").bind(eventId).first<{ join_locked: number }>())?.join_locked === 1;
  } catch (err) {
    if (noColumn(err)) return false;
    throw err;
  }
}

async function setJoinLocked(db: D1Database, eventId: string, locked: boolean) {
  const save = () => db.prepare("UPDATE events SET join_locked = ?, updated_at = datetime('now') WHERE id = ?").bind(locked ? 1 : 0, eventId).run();
  try {
    await save();
  } catch (err) {
    if (!noColumn(err)) throw err;
    try {
      await db.prepare(JOIN_LOCKED_DDL).run();
    } catch (ddlErr) {
      // Another request added it in the meantime: fine.
      if (!String(ddlErr).includes("duplicate column name")) throw ddlErr;
    }
    await save();
  }
}

async function eventGuests(db: D1Database, eventId: string): Promise<GuestRow[]> {
  const sql = (cols: string) =>
    db.prepare(`SELECT ${cols} FROM guests WHERE event_id = ? ORDER BY is_host DESC, created_at`).bind(eventId).all<GuestRow>();
  try {
    return (await sql("id, event_id, name, is_host, rsvp, created_at, plus_ones")).results;
  } catch (err) {
    if (noColumn(err)) return (await sql("id, event_id, name, is_host, rsvp, created_at")).results;
    throw err;
  }
}

// ---------- event revision: cheap live updates ----------
// The page polls GET /parties/:id every few seconds. Each event has a revision number that goes
// up after every write (see the middleware below); the full payload carries it as `rev`, the poll
// sends it back (`?rev=`), and while it still matches the answer is a tiny {unchanged: true}
// instead of the whole event. Table event_revs (migration 0015); the Worker creates it itself
// when the migration isn't applied. No table, no row or any doubt always means "send everything".
const EVENT_REVS_DDL =
  "CREATE TABLE IF NOT EXISTS event_revs (event_id TEXT PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE, rev INTEGER NOT NULL)";

// What the app sends back: the revision, plus what changes the payload without any write:
// the day in Paris (the photo album opens "on the day of the party") and which optional
// features this deployment has (GIFs, pictures, Spotify).
function revToken(env: Env, rev: number): string {
  const flags = `${env.GIPHY_API_KEY ? 1 : 0}${env.PHOTOS ? 1 : 0}${spotifyEnabled(env) ? 1 : 0}`;
  return `${rev}.${todayInParis().replace(/-/g, "")}.${flags}`;
}

// Creates the event's revision row when it has none (`bump` false), or moves it on by one
// (`bump` true). A new row starts at a random number, so a table that was lost and made again
// can't land on a revision a browser still holds. One statement; nothing is written for an
// event that doesn't exist. Never throws: null means "no revision", and the app then keeps
// fetching the whole event.
async function touchRev(env: Env, eventId: string, bump: boolean): Promise<string | null> {
  const db = env.DB;
  const seed = (crypto.getRandomValues(new Uint32Array(1))[0] >>> 2) + 1;
  const run = () =>
    db
      .prepare(
        `INSERT INTO event_revs (event_id, rev) SELECT ?1, ?2 WHERE EXISTS (SELECT 1 FROM events WHERE id = ?1)
         ON CONFLICT (event_id) DO UPDATE SET rev = rev + ?3 RETURNING rev`,
      )
      .bind(eventId, seed, bump ? 1 : 0)
      .first<{ rev: number }>();
  try {
    let row: { rev: number } | null;
    try {
      row = await run();
    } catch (err) {
      if (!String(err).includes("no such table")) throw err;
      await db.prepare(EVENT_REVS_DDL).run();
      row = await run();
    }
    return row ? revToken(env, row.rev) : null;
  } catch (err) {
    console.error("event revision", err);
    return null;
  }
}

// The revision to send with a full payload. Must be read BEFORE the event's data: a write
// that lands in between then gives "data newer than its revision", which only costs one more
// full fetch; the other order could leave a browser with old data and the new revision.
async function currentRev(env: Env, eventId: string): Promise<string | null> {
  try {
    const row = await env.DB.prepare("SELECT rev FROM event_revs WHERE event_id = ?").bind(eventId).first<{ rev: number }>();
    if (row) return revToken(env, row.rev);
  } catch (err) {
    if (!String(err).includes("no such table")) {
      console.error("event revision", err);
      return null;
    }
  }
  return touchRev(env, eventId, false);
}

// The cheap poll: true only when this token still opens the event (as a guest, or through an
// alias of a merged duplicate) AND the event is still at the revision the app holds. One read.
// Anything else (removed guest, unknown token, deleted event, another revision, a table that
// isn't there, a database error) is false: the caller then answers exactly as without `rev`.
async function pollUnchanged(c: Context<App>, eventId: string, known: string): Promise<boolean> {
  const hash = await tokenHash(c);
  if (!hash || known.length > 60) return false;
  try {
    const row = await c.env.DB.prepare(
      `SELECT (SELECT rev FROM event_revs WHERE event_id = ?1) AS rev,
              (SELECT 1 FROM guests WHERE token_hash = ?2 AND event_id = ?1) AS guest,
              (SELECT 1 FROM guest_aliases a JOIN guests g ON g.id = a.guest_id WHERE a.token_hash = ?2 AND g.event_id = ?1) AS alias`,
    )
      .bind(eventId, hash)
      .first<{ rev: number | null; guest: number | null; alias: number | null }>();
    return !!row && typeof row.rev === "number" && (row.guest === 1 || row.alias === 1) && revToken(c.env, row.rev) === known;
  } catch {
    return false; // e.g. before migration 0008 or 0015: the full path sorts it out
  }
}

// Which event a request has (maybe) changed: any write under /parties/:id that wasn't refused.
// Listed here are the few writes that change nothing guests see: a calendar ticket and the
// Spotify consent link (rows of rate_limits / spotify_states), and a comment picture, which
// shows up only once a comment names it.
const NO_REV_BUMP = /^\/(calendar|spotify\/connect|comment-images)\/?$/;
function writtenEvent(c: Context<App>): string | null {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(c.req.method)) return null;
  // 4xx: refused before anything was written. 5xx: something may have been written before it failed.
  if (c.res.status >= 400 && c.res.status < 500) return null;
  const m = /^\/api\/parties\/([^/]+)(\/.*)?$/.exec(c.req.path);
  if (!m || (m[2] && NO_REV_BUMP.test(m[2]))) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return null;
  }
}

async function fullEvent(env: Env, event: EventRow, me: GuestRow) {
  const db = env.DB;
  const results = await eventGuests(db, event.id);
  const meRow = results.find((g) => g.id === me.id);
  const max = await plusOnesMax(db, event.id);
  const owner = await ownerId(db, event.id);
  return {
    event,
    me: publicGuest(meRow ? { ...meRow, rsvp: me.rsvp, name: me.name } : me, owner),
    guests: results.map((g) => publicGuest(g, owner)),
    plusOnes: { enabled: max !== null, max: max ?? 0 },
    joining: { locked: await joinLocked(db, event.id) },
    ...(await listComments(db, event.id)), // comments, commentsMore, commentRefs
    items: await listItems(db, event.id),
    spotify: await spotifyStatus(env, event.id),
    gifs: !!env.GIPHY_API_KEY,
    photos: await photosStatus(env, event, me),
    pictures: !!env.PHOTOS, // photos/GIFs from the phone in comments
  };
}

// ---------- routes ----------

// Security headers for every API response (the pages get theirs from public/_headers,
// event pages included: see eventPage).
// Also moves the event's revision on after a write (see "event revision" above), here rather
// than in each route so a new route can't forget it. The new revision goes back in
// `X-Event-Rev`, so the app that made the change doesn't have to fetch the whole event again.
app.use("*", async (c, next) => {
  await next();
  const written = writtenEvent(c);
  if (written) {
    const rev = await touchRev(c.env, written, true); // never throws: a failed bump doesn't fail the request
    if (rev) c.res.headers.set("X-Event-Rev", rev);
  }
  // The event itself is private to its guests and changes all the time: never cached.
  if (c.req.method === "GET" && /^\/api\/parties\/[^/]+\/?$/.test(c.req.path)) c.res.headers.set("Cache-Control", "private, no-store");
  c.res.headers.set("X-Content-Type-Options", "nosniff");
  c.res.headers.set("X-Frame-Options", "DENY");
  c.res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  c.res.headers.set("Strict-Transport-Security", "max-age=31536000");
});

// Host creates an event and becomes its first guest.
app.post("/parties", async (c) => {
  await throttle(c, "create", clientIp(c));
  const b = await body(c);
  const event: EventRow = {
    id: randomId(),
    title: str(b.title, "title", LIMITS.title, true),
    description: str(b.description, "description", LIMITS.description),
    date: dateStr(b.date),
    time: timeStr(b.time),
    address: str(b.address, "address", LIMITS.address),
    theme: str(b.theme, "theme", LIMITS.theme),
    playlist_url: urlStr(b.playlist_url, "playlist_url"),
    playlist_note: str(b.playlist_note, "playlist_note", LIMITS.note),
  };
  const hostName = str(b.hostName, "hostName", LIMITS.name, true);
  const host = await insertGuest(c.env.DB, event.id, hostName, true);
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO events (${EVENT_COLS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      event.id,
      event.title,
      event.description,
      event.date,
      event.time,
      event.address,
      event.theme,
      event.playlist_url,
      event.playlist_note,
    ),
    host.stmt,
  ]);
  return c.json({ eventId: event.id, guest: host.guest }, 201);
});

// Without a valid guest token: a teaser for the join screen.
// With one: full event, guest list and who "me" is.
// With a valid token and `?rev=` still current: {unchanged: true} (the live poll, one read).
app.get("/parties/:id", async (c) => {
  const id = c.req.param("id");
  const known = c.req.query("rev");
  if (known && (await pollUnchanged(c, id, known))) return c.json({ unchanged: true });
  // Before any of the event's data is read (see currentRev). Only for callers with a token.
  const rev = (await tokenHash(c)) ? await currentRev(c.env, id) : null;
  const event = await getEvent(c.env.DB, id);
  const me = await currentGuest(c, event.id);
  if (me) return c.json({ ...(await fullEvent(c.env, event, me)), rev });
  const stats = await withPlusOnesFallback((going) =>
    c.env.DB.prepare(
      `SELECT
         (SELECT group_concat(name, ' et ') FROM (SELECT name FROM guests WHERE event_id = ?1 AND is_host = 1 ORDER BY created_at)) AS host,
         ${going("event_id = ?1")} AS going`,
    )
      .bind(event.id)
      .first<{ host: string | null; going: number }>(),
  );
  return c.json({
    preview: { title: event.title, date: event.date, time: event.time, theme: event.theme, background_version: event.background_version ?? 0, color: event.color ?? "", hostName: stats?.host, going: stats?.going ?? 0, closed: joinClosed(event), locked: await joinLocked(c.env.DB, event.id), removed: await wasRemoved(c, event.id) },
  });
});

// Hosts can make another guest a co-host (same powers), or take it back. Not themselves,
// so an event always keeps at least one host.
app.put("/parties/:id/guests/:guestId/host", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  if (me.is_host !== 1) throw new HttpError(403, "Seul l'hôte peut ajouter un co-hôte", "Only the host can add a co-host", "Yalnızca ev sahibi ortak ev sahibi ekleyebilir");
  const guestId = c.req.param("guestId");
  if (guestId === me.id) throw new HttpError(400, "Vous ne pouvez pas changer votre propre rôle", "You can't change your own role", "Kendi rolünüzü değiştiremezsiniz");
  const isHost = (await body(c)).isHost;
  if (typeof isHost !== "boolean") throw new HttpError(400, "isHost doit être vrai ou faux", "isHost must be true or false", "isHost true veya false olmalı");
  if (guestId === (await ownerId(c.env.DB, event.id))) throw new HttpError(403, "Le créateur de l'événement reste hôte", "The event's creator stays a host", "Etkinliği oluşturan kişi ev sahibi olarak kalır");
  const res = await c.env.DB.prepare("UPDATE guests SET is_host = ? WHERE id = ? AND event_id = ?")
    .bind(isHost ? 1 : 0, guestId, event.id)
    .run();
  if (!res.meta.changes) throw new HttpError(404, "Invité introuvable", "Guest not found", "Davetli bulunamadı");
  return c.json(await fullEvent(c.env, event, me));
});

// Hosts clean up the guest list, e.g. someone who joined twice from two phones.
// DELETE …/guests/:guestId removes the guest with their comments, reactions and songs. What they
// added to the "who brings what" list stays, and what they had claimed is free again
// (ON DELETE SET NULL in checklist_items).
// DELETE …/guests/:guestId?into=<otherId> merges them into another guest instead: their
// comments, reactions, songs and RSVP move over, and their link keeps working as that
// guest (guest_aliases), so they don't come back as a new duplicate.
app.delete("/parties/:id/guests/:guestId", async (c) => {
  const db = c.env.DB;
  const event = await getEvent(db, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  if (me.is_host !== 1) throw new HttpError(403, "Seul l'hôte peut retirer un invité", "Only the host can remove a guest", "Yalnızca ev sahibi bir davetliyi çıkarabilir");
  const dupId = c.req.param("guestId");
  if (dupId === me.id) throw new HttpError(400, "Vous ne pouvez pas vous retirer vous-même", "You can't remove yourself", "Kendinizi çıkaramazsınız");
  const dup = await db.prepare("SELECT id, is_host, rsvp FROM guests WHERE id = ? AND event_id = ?")
    .bind(dupId, event.id)
    .first<{ id: string; is_host: number; rsvp: Rsvp | null }>();
  if (!dup) throw new HttpError(404, "Invité introuvable", "Guest not found", "Davetli bulunamadı");
  if (dup.id === (await ownerId(db, event.id))) throw new HttpError(403, "Le créateur de l'événement ne peut pas être retiré", "The event's creator can't be removed", "Etkinliği oluşturan kişi çıkarılamaz");

  const intoId = c.req.query("into");
  if (!intoId) {
    const files = await photoKeys(db, event.id, "guest_id = ?", dup.id);
    // Their comments go with them (cascade), so the pictures those comments carry must go too.
    const { results: withPictures } = await db.prepare("SELECT body FROM comments WHERE guest_id = ? AND event_id = ? AND body LIKE '%[img:%'").bind(dup.id, event.id).all<{ body: string }>();
    files.push(...withPictures.flatMap((r) => commentImageIds(r.body)).map((id) => commentImageKey(event.id, id)));
    const stmts = [];
    // Remember their tokens so the same browser can't simply join again.
    stmts.push(db.prepare(REMOVED_GUESTS_DDL));
    stmts.push(db.prepare("INSERT OR IGNORE INTO removed_guests (token_hash, event_id) SELECT token_hash, event_id FROM guests WHERE id = ?").bind(dup.id));
    if (await hasAliases(db)) {
      stmts.push(db.prepare("INSERT OR IGNORE INTO removed_guests (token_hash, event_id) SELECT token_hash, ?1 FROM guest_aliases WHERE guest_id = ?2").bind(event.id, dup.id));
    }
    stmts.push(db.prepare("DELETE FROM guests WHERE id = ?").bind(dup.id)); // the rest cascades
    await db.batch(stmts);
    if (c.env.PHOTOS) {
      const bucket = c.env.PHOTOS;
      const deleteFiles = async () => {
        // Plus the pictures they uploaded and never put in a comment.
        files.push(...(await listCommentImages(bucket, event.id)).filter((o) => o.guest === dup.id).map((o) => o.key));
        for (let i = 0; i < files.length; i += 1000) await bucket.delete(files.slice(i, i + 1000));
      };
      c.executionCtx.waitUntil(deleteFiles().catch((err) => console.error("removed guest's files", err)));
    }
    return c.json(await fullEvent(c.env, event, me));
  }
  if (intoId === dup.id) throw new HttpError(400, "Choisissez un autre invité", "Pick a different guest", "Başka bir davetli seçin");
  const keep = await db.prepare("SELECT id FROM guests WHERE id = ? AND event_id = ?").bind(intoId, event.id).first();
  if (!keep) throw new HttpError(404, "Invité introuvable", "Guest not found", "Davetli bulunamadı");

  const stmts = [
    db.prepare("UPDATE comments SET guest_id = ?1 WHERE guest_id = ?2").bind(intoId, dup.id),
    // One reaction per guest per comment: keep the original's when both reacted.
    db.prepare("DELETE FROM comment_likes WHERE guest_id = ?2 AND comment_id IN (SELECT comment_id FROM comment_likes WHERE guest_id = ?1)").bind(intoId, dup.id),
    db.prepare("UPDATE comment_likes SET guest_id = ?1 WHERE guest_id = ?2").bind(intoId, dup.id),
    db.prepare("UPDATE song_adds SET guest_id = ?1 WHERE guest_id = ?2").bind(intoId, dup.id),
    db.prepare("UPDATE spotify_links SET guest_id = ?1 WHERE guest_id = ?2").bind(intoId, dup.id),
    db.prepare("DELETE FROM spotify_states WHERE guest_id = ?").bind(dup.id),
    // Keep the original's answer if they gave one; a host duplicate keeps host rights.
    db.prepare("UPDATE guests SET rsvp = COALESCE(rsvp, ?2), is_host = MAX(is_host, ?3), updated_at = datetime('now') WHERE id = ?1")
      .bind(intoId, dup.rsvp, dup.is_host),
  ];
  if (await db.prepare("SELECT 1 FROM pragma_table_info('guests') WHERE name = 'plus_ones'").first()) {
    // The original keeps their companions; if they had none, they take the duplicate's.
    stmts.push(
      db.prepare("UPDATE guests SET plus_ones = (SELECT plus_ones FROM guests WHERE id = ?2) WHERE id = ?1 AND plus_ones = '[]'").bind(intoId, dup.id),
    );
  }
  if (await hasTable(db, "photos")) {
    stmts.push(db.prepare("UPDATE photos SET guest_id = ?1 WHERE guest_id = ?2").bind(intoId, dup.id));
  }
  if (await hasTable(db, "checklist_items")) {
    // What the duplicate added to the "who brings what" list, and what they said they'd bring.
    stmts.push(
      db.prepare("UPDATE checklist_items SET added_by = ?1 WHERE added_by = ?2").bind(intoId, dup.id),
      db.prepare("UPDATE checklist_items SET claimed_by = ?1 WHERE claimed_by = ?2").bind(intoId, dup.id),
    );
  }
  if (await hasAliases(db)) {
    stmts.push(
      db.prepare("UPDATE guest_aliases SET guest_id = ?1 WHERE guest_id = ?2").bind(intoId, dup.id),
      db.prepare("INSERT OR REPLACE INTO guest_aliases (token_hash, guest_id) SELECT token_hash, ?1 FROM guests WHERE id = ?2").bind(intoId, dup.id),
    );
  }
  stmts.push(db.prepare("DELETE FROM guests WHERE id = ?").bind(dup.id));
  await db.batch(stmts); // all or nothing
  const meNow = (await db.prepare("SELECT id, event_id, name, is_host, rsvp, created_at FROM guests WHERE id = ?").bind(me.id).first<GuestRow>())!;
  return c.json(await fullEvent(c.env, event, meNow));
});

// Once the party is over, the link stops letting new people in: only guests who already
// joined (with their name, whatever their RSVP) keep access. "Over" = noon (Paris time) the
// day after the event date, so late arrivals after midnight can still join.
function joinClosed(event: EventRow, now = new Date()): boolean {
  const next = new Date(`${event.date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const closesAt = `${next.toISOString().slice(0, 10)} 12:00`;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: PARTY_TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}` >= closesAt;
}

// Guest joins with just a name and gets a token back.
app.post("/parties/:id/join", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  if (joinClosed(event)) throw new HttpError(403, "La soirée est passée : seuls les invités déjà inscrits peuvent ouvrir cette page.", "This party is over: only guests who already joined can open this page.", "Parti sona erdi: bu sayfayı yalnızca daha önce katılmış davetliler açabilir.");
  // Before the rate limiter: a refused join on a closed event doesn't use up the IP's quota.
  if (await joinLocked(c.env.DB, event.id)) throw new HttpError(403, "Les inscriptions sont fermées : l'organisateur a fermé l'événement aux nouveaux invités.", "Joining is closed: the organizer has closed the event to new guests.", "Kayıtlar kapalı: organizatör etkinliği yeni davetlilere kapattı.");
  await throttle(c, "join", clientIp(c));
  if (await wasRemoved(c, event.id)) throw new HttpError(403, "L'organisateur vous a retiré de cet événement.", "The organizer removed you from this event.", "Organizatör sizi bu etkinlikten çıkardı.");
  const count = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM guests WHERE event_id = ?").bind(event.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= GUESTS_PER_EVENT) throw new HttpError(409, "Cet événement a atteint le nombre maximum d'invités.", "This event has reached the maximum number of guests.", "Bu etkinlik en fazla davetli sayısına ulaştı.");
  const name = str((await body(c)).name, "name", LIMITS.name, true);
  const { stmt, guest } = await insertGuest(c.env.DB, event.id, name, false);
  await stmt.run();
  return c.json({ guest }, 201);
});

app.put("/parties/:id/rsvp", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  const status = (await body(c)).status;
  if (!RSVPS.includes(status as Rsvp)) throw new HttpError(400, "Réponse invalide (going, maybe ou not_going)", "Invalid answer (going, maybe or not_going)", "Geçersiz yanıt (going, maybe veya not_going)");
  await c.env.DB.prepare("UPDATE guests SET rsvp = ?, updated_at = datetime('now') WHERE id = ?")
    .bind(status, me.id)
    .run();
  if (status === "not_going") {
    // Nobody comes with someone who doesn't come.
    try {
      await c.env.DB.prepare("UPDATE guests SET plus_ones = '[]' WHERE id = ?").bind(me.id).run();
    } catch (err) {
      if (!noColumn(err)) throw err;
    }
  }
  return c.json(await fullEvent(c.env, event, { ...me, rsvp: status as Rsvp }));
});

// Who comes with me: { names: ["Léa", "", …] }, one entry per companion, "" = no name.
app.put("/parties/:id/plus-ones", async (c) => {
  const db = c.env.DB;
  const event = await getEvent(db, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  const max = await plusOnesMax(db, event.id);
  if (max === null) throw new HttpError(503, "Les accompagnants ne sont pas encore activés", "Plus-ones aren't enabled yet", "Ek kişi getirme özelliği henüz etkin değil");
  const raw = (await body(c)).names;
  if (!Array.isArray(raw)) throw new HttpError(400, "names doit être une liste de prénoms", "names must be a list of first names", "names bir ad listesi olmalı");
  const names = raw.map((n) => str(n, "name", LIMITS.name));
  if (names.length && me.rsvp !== "going" && me.rsvp !== "maybe") {
    throw new HttpError(400, "Répondez « Oui » ou « Peut-être » avant d'ajouter des accompagnants", "Answer “Yes” or “Maybe” before adding plus-ones", "Ek kişi eklemeden önce “Evet” veya “Belki” yanıtını verin");
  }
  // Hosts set the rule, so it doesn't apply to them (up to the app's cap).
  const limit = me.is_host === 1 ? PLUS_ONES_CAP : max;
  if (names.length > limit) {
    throw new HttpError(
      400,
      limit ? `Vous pouvez venir avec ${limit} personne${limit > 1 ? "s" : ""} au plus` : "L'hôte n'a pas prévu d'accompagnants",
      limit ? `You can bring ${limit} ${limit > 1 ? "people" : "person"} at most` : "The host hasn't allowed plus-ones",
      limit ? `Yanınızda en fazla ${limit} kişi getirebilirsiniz` : "Ev sahibi ek kişi getirilmesine izin vermiyor",
    );
  }
  await db.prepare("UPDATE guests SET plus_ones = ?, updated_at = datetime('now') WHERE id = ?")
    .bind(JSON.stringify(names), me.id)
    .run();
  return c.json(await fullEvent(c.env, event, me));
});

// Host setting: { max: 0..10 }, how many companions each guest may bring (0 = none, 10 = no limit).
// Guests who already said more keep their answer; they just can't add more.
app.put("/parties/:id/plus-ones-settings", async (c) => {
  const db = c.env.DB;
  const event = await getEvent(db, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  if (me.is_host !== 1) throw new HttpError(403, "Seul l'hôte peut changer ce réglage", "Only the host can change this setting", "Bu ayarı yalnızca ev sahibi değiştirebilir");
  if ((await plusOnesMax(db, event.id)) === null) throw new HttpError(503, "Les accompagnants ne sont pas encore activés", "Plus-ones aren't enabled yet", "Ek kişi getirme özelliği henüz etkin değil");
  const max = (await body(c)).max;
  if (typeof max !== "number" || !Number.isInteger(max) || max < 0 || max > PLUS_ONES_CAP) {
    throw new HttpError(400, `max doit être un nombre entre 0 et ${PLUS_ONES_CAP}`, `max must be a number between 0 and ${PLUS_ONES_CAP}`, `max 0 ile ${PLUS_ONES_CAP} arasında bir sayı olmalı`);
  }
  await db.prepare("UPDATE events SET plus_ones_max = ?, updated_at = datetime('now') WHERE id = ?").bind(max, event.id).run();
  return c.json(await fullEvent(c.env, event, me));
});

// Host setting: { locked: true } closes the event to new guests. The shared link then lets
// nobody join; guests already in, their tokens and personal links are not affected.
app.put("/parties/:id/join-settings", async (c) => {
  const db = c.env.DB;
  const event = await getEvent(db, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  if (me.is_host !== 1) throw new HttpError(403, "Seul l'hôte peut changer ce réglage", "Only the host can change this setting", "Bu ayarı yalnızca ev sahibi değiştirebilir");
  const locked = (await body(c)).locked;
  if (typeof locked !== "boolean") throw new HttpError(400, "locked doit être vrai ou faux", "locked must be true or false", "locked true veya false olmalı");
  await setJoinLocked(db, event.id, locked);
  return c.json(await fullEvent(c.env, event, me));
});

// Rename yourself.
app.patch("/parties/:id/me", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  const name = str((await body(c)).name, "name", LIMITS.name, true);
  await c.env.DB.prepare("UPDATE guests SET name = ?, updated_at = datetime('now') WHERE id = ?")
    .bind(name, me.id)
    .run();
  return c.json(await fullEvent(c.env, event, { ...me, name }));
});

// Host edits event details.
app.patch("/parties/:id", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  if (me.is_host !== 1) throw new HttpError(403, "Seul l'hôte peut modifier l'événement", "Only the host can edit the event", "Etkinliği yalnızca ev sahibi düzenleyebilir");
  const b = await body(c);
  const next: EventRow = {
    ...event,
    title: "title" in b ? str(b.title, "title", LIMITS.title, true) : event.title,
    description: "description" in b ? str(b.description, "description", LIMITS.description) : event.description,
    date: "date" in b ? dateStr(b.date) : event.date,
    time: "time" in b ? timeStr(b.time) : event.time,
    address: "address" in b ? str(b.address, "address", LIMITS.address) : event.address,
    theme: "theme" in b ? str(b.theme, "theme", LIMITS.theme) : event.theme,
    playlist_url: "playlist_url" in b ? urlStr(b.playlist_url, "playlist_url") : event.playlist_url,
    playlist_note: "playlist_note" in b ? str(b.playlist_note, "playlist_note", LIMITS.note) : event.playlist_note,
  };
  await c.env.DB.prepare(
    `UPDATE events SET title = ?, description = ?, date = ?, time = ?, address = ?,
       theme = ?, playlist_url = ?, playlist_note = ?, updated_at = datetime('now') WHERE id = ?`,
  )
    .bind(
      next.title,
      next.description,
      next.date,
      next.time,
      next.address,
      next.theme,
      next.playlist_url,
      next.playlist_note,
      event.id,
    )
    .run();
  // A different playlist means the Spotify connection must be redone for it.
  if (next.playlist_url !== event.playlist_url) {
    await c.env.DB.prepare("DELETE FROM spotify_links WHERE event_id = ?").bind(event.id).run();
  }
  return c.json(await fullEvent(c.env, next, me));
});

// Deletes an event completely: its files in R2 (album photos, their thumbnails, comment pictures:
// everything under "<event id>/"), then its row, which takes every other row with it (ON DELETE
// CASCADE: guests, comments, reactions, songs, Spotify link and consent states, background picture,
// album list, guest aliases, removed-guest markers, "who brings what" items, revision).
// The ONE way an event is deleted: the owner's button and the nightly retention both come here.
// Files first: if that fails the event is still there, and deleting it can simply be tried again.
async function deleteEvent(env: Env, eventId: string) {
  if (env.PHOTOS) await deletePrefix(env.PHOTOS, `${eventId}/`);
  await env.DB.prepare("DELETE FROM events WHERE id = ?").bind(eventId).run();
}

// The owner (creator) deletes the event for everyone; co-hosts can't.
app.delete("/parties/:id", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  if (me.id !== (await ownerId(c.env.DB, event.id))) throw new HttpError(403, "Seul le créateur de l'événement peut le supprimer", "Only the event's creator can delete it", "Etkinliği yalnızca onu oluşturan kişi silebilir");
  await deleteEvent(c.env, event.id);
  return c.json({ deleted: true });
});

// "Mes événements": the browser sends the tokens it holds and gets back the events
// they still open, with whether it hosts each one. Tokens of deleted events (or
// unknown ones) are simply missing from the answer.
app.post("/mine", async (c) => {
  const tokens = (await body(c)).tokens;
  if (!Array.isArray(tokens)) throw new HttpError(400, "tokens doit être une liste", "tokens must be a list", "tokens bir liste olmalı");
  const clean = [...new Set(tokens.filter((t): t is string => typeof t === "string" && t.length > 0 && t.length <= 100))].slice(0, 90);
  if (!clean.length) return c.json({ events: [] });
  const hashes = await Promise.all(clean.map(sha256));
  const marks = hashes.map(() => "?").join(", ");
  // Tokens of merged duplicates (guest_aliases) count too, once migration 0008 is in.
  const aliased = (await hasAliases(c.env.DB)) ? ` OR g.id IN (SELECT guest_id FROM guest_aliases WHERE token_hash IN (${marks}))` : "";
  const { results } = await withPlusOnesFallback((going) =>
    c.env.DB.prepare(
      `SELECT e.id, e.title, e.date, e.time, g.is_host, g.rsvp,
         ${going("event_id = e.id")} AS going
       FROM guests g JOIN events e ON e.id = g.event_id
       WHERE g.token_hash IN (${marks})${aliased}
       ORDER BY e.date, e.time`,
    )
      .bind(...hashes, ...(aliased ? hashes : []))
      .all<{ id: string; title: string; date: string; time: string; is_host: number; rsvp: Rsvp | null; going: number }>(),
  );
  return c.json({
    events: results.map((r) => ({ id: r.id, title: r.title, date: r.date, time: r.time, isHost: r.is_host === 1, rsvp: r.rsvp, going: r.going })),
  });
});

// ---------- comment wall ----------

app.get("/parties/:id/comments", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  await requireGuest(c, event.id);
  // ?before=<seq of the oldest comment held>&limit=<1 to 200>: the page before that comment.
  const num = (name: string, fallback: number | null) => {
    const raw = c.req.query(name);
    if (raw === undefined || raw === "") return fallback;
    if (!/^[0-9]{1,15}$/.test(raw) || Number(raw) < 1) throw new HttpError(400, "Paramètre invalide", "Invalid parameter", "Geçersiz parametre");
    return Number(raw);
  };
  const before = num("before", null);
  const limit = Math.min(num("limit", COMMENTS_PAGE)!, COMMENTS_PAGE);
  return c.json(await listComments(c.env.DB, event.id, before, limit));
});

app.post("/parties/:id/comments", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  const text = str((await body(c)).body, "body", LIMITS.comment, true);
  await requireOwnImages(c.env, event.id, commentImageIds(text), me.id);
  const recent = await c.env.DB.prepare(
    "SELECT COUNT(*) AS n FROM comments WHERE guest_id = ? AND created_at > datetime('now', '-1 minute')",
  )
    .bind(me.id)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= 20) throw new HttpError(429, "Doucement ! Réessayez dans une minute", "Easy there! Try again in a minute", "Biraz yavaş! Bir dakika sonra tekrar deneyin");
  await c.env.DB.prepare("INSERT INTO comments (id, event_id, guest_id, body) VALUES (?, ?, ?, ?)")
    .bind(randomId(9), event.id, me.id, text)
    .run();
  return c.json(await listComments(c.env.DB, event.id), 201);
});

// React to a comment with an emoji ({ liked: true, emoji: "😂" }), or remove your
// reaction ({ liked: false }). One reaction per guest per comment: a new one replaces it.
app.put("/parties/:id/comments/:commentId/like", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  const commentId = c.req.param("commentId");
  const row = await c.env.DB.prepare("SELECT id FROM comments WHERE id = ? AND event_id = ?").bind(commentId, event.id).first();
  if (!row) throw new HttpError(404, "Commentaire introuvable", "Comment not found", "Yorum bulunamadı");
  const input = await body(c);
  if (input.liked === false) {
    await c.env.DB.prepare("DELETE FROM comment_likes WHERE comment_id = ? AND guest_id = ?").bind(commentId, me.id).run();
  } else {
    const emoji = input.emoji === undefined ? "❤️" : String(input.emoji);
    if (emoji.length > 16 || !/^(\p{Extended_Pictographic}|\p{Regional_Indicator})/u.test(emoji) || /[\p{L}\p{N}<>&"']/u.test(emoji)) {
      throw new HttpError(400, "Réaction invalide", "Invalid reaction", "Geçersiz tepki");
    }
    await c.env.DB.prepare(
      `INSERT INTO comment_likes (comment_id, guest_id, emoji) VALUES (?, ?, ?)
       ON CONFLICT (comment_id, guest_id) DO UPDATE SET emoji = excluded.emoji, created_at = datetime('now')`,
    )
      .bind(commentId, me.id, emoji)
      .run();
  }
  return c.json(await listComments(c.env.DB, event.id));
});

// GIF search for comments, proxied so the GIPHY key stays secret. A comment stores a GIF
// as a "[gif:ID]" line; the app turns it into an image from media.giphy.com.
app.get("/parties/:id/gifs", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  if (!c.env.GIPHY_API_KEY) throw new HttpError(503, "Les GIFs ne sont pas activés", "GIFs aren't enabled", "GIF'ler etkin değil");
  await throttle(c, "search", me.id);
  const q = (c.req.query("q") || "").trim().slice(0, 50);
  const base = c.env.GIPHY_API_URL || "https://api.giphy.com/v1";
  const params = new URLSearchParams({ api_key: c.env.GIPHY_API_KEY, limit: "24", rating: "pg-13", lang: "fr" });
  if (q) params.set("q", q);
  const url = `${base}/gifs/${q ? "search" : "trending"}?${params}`;

  // Cache results for an hour: the free GIPHY key allows about 100 searches an hour.
  const cache = (globalThis as any).caches?.default as Cache | undefined;
  const cacheKey = new Request(`https://gif-cache.internal/${q ? "search" : "trending"}?q=${encodeURIComponent(q.toLowerCase())}`);
  let res = cache ? await cache.match(cacheKey) : undefined;
  if (!res) {
    await throttle(c, "giphy", "site", "Trop de recherches de GIFs pour le moment. Réessayez un peu plus tard.", "Too many GIF searches right now. Try again a little later.", "Şu anda çok fazla GIF araması yapılıyor. Biraz sonra tekrar deneyin.");
    const upstream = await fetch(url);
    if (!upstream.ok) throw new HttpError(502, "La recherche de GIFs ne répond pas, réessayez plus tard", "GIF search isn't responding, try again later", "GIF araması yanıt vermiyor, daha sonra tekrar deneyin");
    const data = (await upstream.json()) as { data?: any[] };
    const gifs = (data.data || [])
      .filter((g) => typeof g?.id === "string" && /^[A-Za-z0-9]+$/.test(g.id))
      .map((g) => {
        const img = g.images?.fixed_width_small || g.images?.fixed_width || {};
        return { id: g.id, title: String(g.title || ""), preview: String(img.webp || img.url || ""), width: Number(img.width) || 100, height: Number(img.height) || 100 };
      })
      .filter((g) => g.preview.startsWith("https://"));
    res = new Response(JSON.stringify({ gifs }), { headers: { "Content-Type": "application/json", "Cache-Control": "max-age=3600" } });
    if (cache) c.executionCtx.waitUntil(cache.put(cacheKey, res.clone()));
  }
  return new Response(res.body, { headers: { "Content-Type": "application/json" } });
});

// Authors edit their own comments ({ body }). The app keeps the reply/GIF/picture lines.
app.patch("/parties/:id/comments/:commentId", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  const commentId = c.req.param("commentId");
  const row = await c.env.DB.prepare("SELECT guest_id, body FROM comments WHERE id = ? AND event_id = ?")
    .bind(commentId, event.id)
    .first<{ guest_id: string; body: string }>();
  if (!row) throw new HttpError(404, "Commentaire introuvable", "Comment not found", "Yorum bulunamadı");
  if (row.guest_id !== me.id) throw new HttpError(403, "Vous ne pouvez modifier que vos propres commentaires", "You can only edit your own comments", "Yalnızca kendi yorumlarınızı düzenleyebilirsiniz");
  const text = str((await body(c)).body, "body", LIMITS.comment, true);
  // Pictures dropped from the comment are deleted from storage.
  const kept = new Set(commentImageIds(text));
  const before = commentImageIds(row.body);
  await requireOwnImages(c.env, event.id, [...kept].filter((id) => !before.includes(id)), me.id);
  const dropped = before.filter((id) => !kept.has(id));
  c.executionCtx.waitUntil(deleteCommentImages(c.env, event.id, dropped, row.guest_id));
  await c.env.DB.prepare("UPDATE comments SET body = ?, edited_at = datetime('now') WHERE id = ?").bind(text, commentId).run();
  return c.json(await listComments(c.env.DB, event.id));
});

// Hosts pin one comment to the top of the wall ({ pinned: true | false }).
app.put("/parties/:id/comments/:commentId/pin", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  if (me.is_host !== 1) throw new HttpError(403, "Seul l'hôte peut épingler un message", "Only the host can pin a message", "Yalnızca ev sahibi mesaj sabitleyebilir");
  const commentId = c.req.param("commentId");
  const exists = await c.env.DB.prepare("SELECT id FROM comments WHERE id = ? AND event_id = ?").bind(commentId, event.id).first();
  if (!exists) throw new HttpError(404, "Commentaire introuvable", "Comment not found", "Yorum bulunamadı");
  const pinned = (await body(c)).pinned !== false;
  await c.env.DB.prepare(
    pinned
      ? "UPDATE events SET pinned_comment_id = ?1, updated_at = datetime('now') WHERE id = ?2"
      : "UPDATE events SET pinned_comment_id = '', updated_at = datetime('now') WHERE id = ?2 AND pinned_comment_id = ?1",
  )
    .bind(commentId, event.id)
    .run();
  return c.json(await listComments(c.env.DB, event.id));
});

// Authors can delete their own comments; the host can delete any.
app.delete("/parties/:id/comments/:commentId", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  const row = await c.env.DB.prepare("SELECT guest_id, body FROM comments WHERE id = ? AND event_id = ?")
    .bind(c.req.param("commentId"), event.id)
    .first<{ guest_id: string; body: string }>();
  if (!row) throw new HttpError(404, "Commentaire introuvable", "Comment not found", "Yorum bulunamadı");
  if (row.guest_id !== me.id && me.is_host !== 1) throw new HttpError(403, "Vous ne pouvez supprimer que vos propres commentaires", "You can only delete your own comments", "Yalnızca kendi yorumlarınızı silebilirsiniz");
  await c.env.DB.prepare("DELETE FROM comments WHERE id = ?").bind(c.req.param("commentId")).run();
  // Pictures attached to the comment live in R2 only: remove them too.
  c.executionCtx.waitUntil(deleteCommentImages(c.env, event.id, commentImageIds(row.body), row.guest_id));
  return c.json(await listComments(c.env.DB, event.id));
});

// ---------- "Qui apporte quoi ?": the shared list of things to bring ----------
// Anyone inside the event adds an item; one guest at a time claims it. The table is created
// here the first time something is written, so the feature doesn't wait for migration 0014
// (which creates the same table). Until then the list simply reads as empty.

const ITEMS_PER_EVENT = 100;
const CHECKLIST_DDL = [
  "CREATE TABLE IF NOT EXISTS checklist_items (id TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE, text TEXT NOT NULL, added_by TEXT REFERENCES guests(id) ON DELETE SET NULL, claimed_by TEXT REFERENCES guests(id) ON DELETE SET NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))",
  "CREATE INDEX IF NOT EXISTS idx_checklist_items_event ON checklist_items(event_id)",
  "CREATE INDEX IF NOT EXISTS idx_checklist_items_added_by ON checklist_items(added_by)",
  "CREATE INDEX IF NOT EXISTS idx_checklist_items_claimed_by ON checklist_items(claimed_by)",
];

// Runs a write on checklist_items, creating the table first when it isn't there yet.
async function withChecklist<T>(db: D1Database, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    if (!String(err).includes("no such table")) throw err;
    await db.batch(CHECKLIST_DDL.map((sql) => db.prepare(sql)));
    return run();
  }
}

type ItemRow = { id: string; text: string; added_by: string | null; added_name: string | null; claimed_by: string | null; claimed_name: string | null };

// Unclaimed items first, then the claimed ones, each in the order they were added. Names come
// from the guests table so renames show up. addedBy is null once that guest was removed.
async function listItems(db: D1Database, eventId: string) {
  let results: ItemRow[];
  try {
    results = (
      await db
        .prepare(
          `SELECT i.id, i.text, i.added_by, a.name AS added_name, i.claimed_by, k.name AS claimed_name
           FROM checklist_items i
           LEFT JOIN guests a ON a.id = i.added_by
           LEFT JOIN guests k ON k.id = i.claimed_by
           WHERE i.event_id = ? ORDER BY (i.claimed_by IS NOT NULL), i.rowid LIMIT ${ITEMS_PER_EVENT}`,
        )
        .bind(eventId)
        .all<ItemRow>()
    ).results;
  } catch (err) {
    if (String(err).includes("no such table")) return [];
    throw err;
  }
  return results.map((r) => ({
    id: r.id,
    text: r.text,
    addedBy: r.added_by && r.added_name !== null ? { id: r.added_by, name: r.added_name } : null,
    claimedBy: r.claimed_by && r.claimed_name !== null ? { id: r.claimed_by, name: r.claimed_name } : null,
  }));
}

const itemGone = () => new HttpError(404, "Cet élément n'est plus dans la liste", "This item is no longer on the list", "Bu madde artık listede değil");
const getItem = (db: D1Database, eventId: string, itemId: string) =>
  db.prepare("SELECT added_by, claimed_by FROM checklist_items WHERE id = ? AND event_id = ?").bind(itemId, eventId).first<{ added_by: string | null; claimed_by: string | null }>();

// Add an item: { text } (1 to 80 characters, on one line).
app.post("/parties/:id/items", async (c) => {
  const db = c.env.DB;
  const event = await getEvent(db, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  const raw = (await body(c)).text;
  const text = str(typeof raw === "string" ? raw.replace(/\s+/g, " ") : raw, "text", LIMITS.item, true);
  await throttle(c, "item", me.id);
  // The count is checked in the same statement, so two people adding at once can't pass the limit.
  const res = await withChecklist(db, () =>
    db
      .prepare(
        `INSERT INTO checklist_items (id, event_id, text, added_by)
         SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM checklist_items WHERE event_id = ?2) < ${ITEMS_PER_EVENT}`,
      )
      .bind(randomId(9), event.id, text, me.id)
      .run(),
  );
  if (!res.meta.changes) throw new HttpError(409, `La liste est pleine (${ITEMS_PER_EVENT} éléments au plus)`, `The list is full (${ITEMS_PER_EVENT} items at most)`, `Liste dolu (en fazla ${ITEMS_PER_EVENT} madde)`);
  return c.json({ items: await listItems(db, event.id) }, 201);
});

// { claimed: true }: "I'll bring it", only while nobody else has it. { claimed: false }: give it
// back; your own claim, or anyone's for a host.
app.put("/parties/:id/items/:itemId/claim", async (c) => {
  const db = c.env.DB;
  const event = await getEvent(db, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  const itemId = c.req.param("itemId");
  const claimed = (await body(c)).claimed;
  if (typeof claimed !== "boolean") throw new HttpError(400, "claimed doit être vrai ou faux", "claimed must be true or false", "claimed true veya false olmalı");
  // One statement decides: of two people tapping at the same time, only one changes the row.
  const res = await withChecklist(db, () =>
    claimed
      ? db.prepare("UPDATE checklist_items SET claimed_by = ?1 WHERE id = ?2 AND event_id = ?3 AND claimed_by IS NULL").bind(me.id, itemId, event.id).run()
      : db.prepare("UPDATE checklist_items SET claimed_by = NULL WHERE id = ?2 AND event_id = ?3 AND (claimed_by = ?1 OR (?4 = 1 AND claimed_by IS NOT NULL))").bind(me.id, itemId, event.id, me.is_host).run(),
  );
  if (!res.meta.changes) {
    const row = await getItem(db, event.id, itemId);
    if (!row) throw itemGone();
    if (claimed && row.claimed_by !== me.id) throw new HttpError(409, "Quelqu'un s'en occupe déjà", "Someone else is already bringing this", "Bunu zaten başka biri üstlendi");
    if (!claimed && row.claimed_by) throw new HttpError(403, "Seule la personne qui s'en occupe, ou un hôte, peut libérer cet élément", "Only the person bringing this, or a host, can free it up", "Bu maddeyi yalnızca onu üstlenen kişi veya bir ev sahibi serbest bırakabilir");
    // Otherwise it is already as asked (claimed by me, or free): nothing to do.
  }
  return c.json({ items: await listItems(db, event.id) });
});

// The person who added an item can delete it while nobody else has claimed it; hosts can delete any.
app.delete("/parties/:id/items/:itemId", async (c) => {
  const db = c.env.DB;
  const event = await getEvent(db, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  const itemId = c.req.param("itemId");
  const res = await withChecklist(db, () =>
    db
      .prepare("DELETE FROM checklist_items WHERE id = ?2 AND event_id = ?3 AND (?4 = 1 OR (added_by = ?1 AND (claimed_by IS NULL OR claimed_by = ?1)))")
      .bind(me.id, itemId, event.id, me.is_host)
      .run(),
  );
  if (!res.meta.changes) {
    const row = await getItem(db, event.id, itemId);
    if (!row) throw itemGone();
    if (row.added_by === me.id) throw new HttpError(403, "Quelqu'un s'en occupe déjà : seul un hôte peut encore le supprimer", "Someone is already bringing this: only a host can still delete it", "Bunu biri üstlendi: artık yalnızca bir ev sahibi silebilir");
    throw new HttpError(403, "Vous ne pouvez supprimer que ce que vous avez ajouté", "You can only delete what you added", "Yalnızca kendi eklediklerinizi silebilirsiniz");
  }
  return c.json({ items: await listItems(db, event.id) });
});

// ---------- colors ----------
// Must match COLORS in public/app.js.
const COLORS = ["", "violet", "metro", "bleu", "vert", "rose", "rouge", "orange", "nuit", "disco", "foret"];
const HEX = /^#[0-9a-f]{6}$/i;

// Must match FONTS and CARDS in public/app.js.
const FONTS = ["bricolage", "system", "playfair", "abril", "limelight", "bebas", "poppins", "spacemono", "pacifico", "lobster", "dancing", "caveat"];
const CARDS = ["hero", "info", "rsvp", "guests", "items", "music", "photos", "comments"];
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

// Per-card fonts, text colors and layout: {"info": {"titleFont": "playfair", "title": "#rrggbb", "textFont": "...", "text": "#rrggbb", "size": "half", "order": 0}, ...}
function validCards(cards: unknown): boolean {
  if (!isObject(cards)) return false;
  return Object.entries(cards).every(
    ([key, style]) =>
      CARDS.includes(key) &&
      isObject(style) &&
      Object.entries(style).every(([prop, v]) =>
        prop === "titleFont" || prop === "textFont"
          ? typeof v === "string" && FONTS.includes(v)
          : prop === "size"
            ? v === "half" && key !== "hero"
            : prop === "order"
              ? Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 20 && key !== "hero"
              : (prop === "title" || prop === "text") && typeof v === "string" && HEX.test(v),
      ),
  );
}

// A preset name, or JSON: either {"theme": preset} or custom colors {"accent","bg","card"} (all "#rrggbb"),
// plus optional "cards" (see validCards).
function validColor(color: unknown): color is string {
  if (typeof color !== "string") return false;
  if (COLORS.includes(color)) return true;
  if (color.length > 4000 || !color.startsWith("{")) return false;
  try {
    const { cards, ...v } = JSON.parse(color);
    if (cards !== undefined && !validCards(cards)) return false;
    const keys = Object.keys(v);
    if ("theme" in v) return keys.length === 1 && typeof v.theme === "string" && COLORS.includes(v.theme);
    return keys.length === 3 && ["accent", "bg", "card"].every((k) => typeof v[k] === "string" && HEX.test(v[k]));
  } catch {
    return false;
  }
}

app.put("/parties/:id/color", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  if (me.is_host !== 1) throw new HttpError(403, "Seul l'hôte peut changer les couleurs", "Only the host can change the colors", "Renkleri yalnızca ev sahibi değiştirebilir");
  const color = (await body(c)).color;
  if (!validColor(color)) throw new HttpError(400, "Couleur inconnue", "Unknown color", "Bilinmeyen renk");
  await c.env.DB.prepare("UPDATE events SET color = ?, updated_at = datetime('now') WHERE id = ?").bind(color, event.id).run();
  return c.json(await fullEvent(c.env, { ...event, color }, me));
});

// ---------- background picture ----------
// The browser resizes the photo before upload; we store the bytes in D1.

const BACKGROUND_TYPES = ["image/jpeg", "image/png", "image/webp"];
const BACKGROUND_MAX_BYTES = 1_000_000;

// Public like the join screen: anyone with the event link can see it.
app.get("/parties/:id/background", async (c) => {
  const row = await c.env.DB.prepare("SELECT mime, data FROM event_backgrounds WHERE event_id = ?")
    .bind(c.req.param("id"))
    .first<{ mime: string; data: ArrayBuffer | number[] }>();
  if (!row) throw new HttpError(404, "Pas d'image de fond", "No background picture", "Arka plan görseli yok");
  const bytes = row.data instanceof ArrayBuffer ? new Uint8Array(row.data) : Uint8Array.from(row.data);
  return new Response(bytes, {
    headers: {
      "Content-Type": row.mime,
      // URLs carry ?v=<version>, so a new picture gets a new URL.
      "Cache-Control": c.req.query("v") ? "public, max-age=31536000, immutable" : "no-cache",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

app.put("/parties/:id/background", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  if (me.is_host !== 1) throw new HttpError(403, "Seul l'hôte peut changer l'image de fond", "Only the host can change the background picture", "Arka plan görselini yalnızca ev sahibi değiştirebilir");
  const mime = (c.req.header("Content-Type") ?? "").split(";")[0].trim();
  if (!BACKGROUND_TYPES.includes(mime)) throw new HttpError(415, "Format d'image non pris en charge (JPEG, PNG ou WebP)", "Unsupported image format (JPEG, PNG or WebP)", "Desteklenmeyen görsel biçimi (JPEG, PNG veya WebP)");
  const data = await c.req.arrayBuffer();
  if (data.byteLength === 0) throw new HttpError(400, "Image vide", "Empty image", "Görsel boş");
  if (data.byteLength > BACKGROUND_MAX_BYTES) throw new HttpError(413, "Image trop lourde (1 Mo max)", "Image too large (1 MB max)", "Görsel çok büyük (en fazla 1 MB)");
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT OR REPLACE INTO event_backgrounds (event_id, mime, data) VALUES (?, ?, ?)").bind(event.id, mime, data),
    c.env.DB.prepare(
      "UPDATE events SET background_version = ABS(background_version) + 1, updated_at = datetime('now') WHERE id = ?",
    ).bind(event.id),
  ]);
  return c.json(await fullEvent(c.env, await getEvent(c.env.DB, event.id), me));
});

app.delete("/parties/:id/background", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  if (me.is_host !== 1) throw new HttpError(403, "Seul l'hôte peut changer l'image de fond", "Only the host can change the background picture", "Arka plan görselini yalnızca ev sahibi değiştirebilir");
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM event_backgrounds WHERE event_id = ?").bind(event.id),
    // Stored negative = no picture. The counter is kept so the next picture gets a new URL
    // (the old one is cached by browsers for a year).
    c.env.DB.prepare("UPDATE events SET background_version = -ABS(background_version), updated_at = datetime('now') WHERE id = ?").bind(event.id),
  ]);
  return c.json(await fullEvent(c.env, { ...event, background_version: 0 }, me));
});

// ---------- photo album ----------
// Guests post photos of the party. The browser resizes each one (about 1600px JPEG, which
// also drops EXIF data such as GPS position) and makes a small thumbnail for the grid.
// Files go to R2, the list of who posted what to D1 (table photos).

const PHOTO_TYPES = ["image/jpeg", "image/webp"];
const PHOTO_MAX_BYTES = 2_000_000;
const THUMB_MAX_BYTES = 300_000;
const PHOTOS_PER_EVENT = 1000;
const PHOTOS_PER_HOUR = 100; // per guest
const PARTY_TZ = "Europe/Paris"; // event dates are local to Paris (the app is in French)

type PhotoRow = { id: string; guest_id: string; name: string; width: number; height: number; created_at: string };

const todayInParis = () => new Intl.DateTimeFormat("en-CA", { timeZone: PARTY_TZ }).format(new Date()); // YYYY-MM-DD

// Album state for this guest, or { enabled: false } until R2 and migration 0009 are in.
async function photosStatus(env: Env, event: EventRow, me: GuestRow) {
  const off = { enabled: false, partyDayOnly: false, canUpload: false, photos: [] };
  if (!env.PHOTOS) return off;
  let partyDay: { photos_party_day: number } | null;
  let rows: PhotoRow[];
  try {
    partyDay = await env.DB.prepare("SELECT photos_party_day FROM events WHERE id = ?").bind(event.id).first();
    rows = (
      await env.DB.prepare(
        `SELECT p.id, p.guest_id, g.name, p.width, p.height, p.created_at
         FROM photos p JOIN guests g ON g.id = p.guest_id
         WHERE p.event_id = ? ORDER BY p.created_at DESC, p.rowid DESC LIMIT ${PHOTOS_PER_EVENT}`,
      )
        .bind(event.id)
        .all<PhotoRow>()
    ).results;
  } catch (err) {
    if (/no such (table|column)/.test(String(err))) return off; // before migration 0009
    throw err;
  }
  const partyDayOnly = partyDay?.photos_party_day === 1;
  return {
    enabled: true,
    partyDayOnly,
    canUpload: me.is_host === 1 || !partyDayOnly || todayInParis() >= event.date,
    photos: rows.map((r) => ({ id: r.id, guestId: r.guest_id, name: r.name, width: r.width, height: r.height, createdAt: r.created_at })),
  };
}

function requireBucket(env: Env): R2Bucket {
  if (!env.PHOTOS) throw new HttpError(503, "L'album photo n'est pas encore activé sur ce site", "The photo album isn't enabled on this site yet", "Fotoğraf albümü bu sitede henüz etkin değil");
  return env.PHOTOS;
}

const photoKey = (eventId: string, photoId: string, thumb = false) => `${eventId}/${photoId}${thumb ? ".thumb" : ""}`;

// R2 keys of an event's photos matching a condition, e.g. one guest's.
async function photoKeys(db: D1Database, eventId: string, where: string, ...params: string[]): Promise<string[]> {
  if (!(await hasTable(db, "photos"))) return [];
  const { results } = await db.prepare(`SELECT id FROM photos WHERE event_id = ? AND ${where}`).bind(eventId, ...params).all<{ id: string }>();
  return results.flatMap((r) => [photoKey(eventId, r.id), photoKey(eventId, r.id, true)]);
}

async function deletePrefix(bucket: R2Bucket, prefix: string) {
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix, cursor, limit: 1000 });
    if (page.objects.length) await bucket.delete(page.objects.map((o) => o.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
}

// Is this really a JPEG or WebP (not something else with an image Content-Type)?
function looksLikeImage(bytes: Uint8Array, mime: string): boolean {
  if (mime === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const tag = (from: number) => String.fromCharCode(...bytes.slice(from, from + 4));
  return tag(0) === "RIFF" && tag(8) === "WEBP";
}

async function imageFile(value: unknown, field: string, maxBytes: number): Promise<{ bytes: Uint8Array; mime: string }> {
  if (!(value instanceof File)) throw new HttpError(400, `Photo manquante (${field})`, `Missing photo (${field})`, `Fotoğraf eksik (${field})`);
  const mime = value.type.split(";")[0].trim();
  if (!PHOTO_TYPES.includes(mime)) throw new HttpError(415, "Format de photo non pris en charge", "Unsupported photo format", "Desteklenmeyen fotoğraf biçimi");
  if (value.size === 0) throw new HttpError(400, "Photo vide", "Empty photo", "Fotoğraf boş");
  if (value.size > maxBytes) throw new HttpError(413, `Photo trop lourde (${Math.round(maxBytes / 1_000_000)} Mo max)`, `Photo too large (${Math.round(maxBytes / 1_000_000)} MB max)`, `Fotoğraf çok büyük (en fazla ${Math.round(maxBytes / 1_000_000)} MB)`);
  const bytes = new Uint8Array(await value.arrayBuffer());
  if (!looksLikeImage(bytes, mime)) throw new HttpError(415, "Ce fichier n'est pas une photo", "This file isn't a photo", "Bu dosya bir fotoğraf değil");
  return { bytes, mime };
}

// Upload one photo: multipart form with "photo" (the big one), "thumb", "width" and "height".
app.post("/parties/:id/photos", async (c) => {
  const db = c.env.DB;
  const event = await getEvent(db, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  const bucket = requireBucket(c.env);
  const status = await photosStatus(c.env, event, me);
  if (!status.enabled) throw new HttpError(503, "L'album photo n'est pas encore activé sur ce site", "The photo album isn't enabled on this site yet", "Fotoğraf albümü bu sitede henüz etkin değil");
  if (!status.canUpload) throw new HttpError(403, "L'album ouvre le jour de la fête", "The album opens on the day of the party", "Albüm parti günü açılacak");
  if (status.photos.length >= PHOTOS_PER_EVENT) throw new HttpError(409, "L'album est plein", "The album is full", "Albüm dolu");
  const recent = await db
    .prepare("SELECT COUNT(*) AS n FROM photos WHERE guest_id = ? AND created_at > datetime('now', '-1 hour')")
    .bind(me.id)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= PHOTOS_PER_HOUR) throw new HttpError(429, "Ça fait beaucoup de photos ! Réessayez dans un moment", "That's a lot of photos! Try again in a bit", "Çok fazla fotoğraf oldu! Biraz sonra tekrar deneyin");

  let form: Record<string, unknown>;
  try {
    form = await c.req.parseBody();
  } catch {
    throw new HttpError(400, "Requête invalide", "Invalid request", "Geçersiz istek");
  }
  const photo = await imageFile(form.photo, "photo", PHOTO_MAX_BYTES);
  const thumb = await imageFile(form.thumb, "thumb", THUMB_MAX_BYTES);
  const size = (v: unknown) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > 10000) throw new HttpError(400, "Dimensions invalides", "Invalid dimensions", "Geçersiz boyutlar");
    return n;
  };
  const width = size(form.width);
  const height = size(form.height);

  const id = randomId(12);
  await Promise.all([
    bucket.put(photoKey(event.id, id), photo.bytes, { httpMetadata: { contentType: photo.mime } }),
    bucket.put(photoKey(event.id, id, true), thumb.bytes, { httpMetadata: { contentType: thumb.mime } }),
  ]);
  await db
    .prepare("INSERT INTO photos (id, event_id, guest_id, width, height, bytes) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, event.id, me.id, width, height, photo.bytes.byteLength)
    .run();
  return c.json({ id, photos: await photosStatus(c.env, event, me) }, 201);
});

// The image itself. Like the background, it works from an <img> tag without the guest
// token: the event id and photo id are both random, so the URL can't be guessed.
// ?thumb=1 gives the small version, ?download=1 asks the browser to save it.
app.get("/parties/:id/photos/:photoId", async (c) => {
  const eventId = c.req.param("id");
  const photoId = c.req.param("photoId");
  const bucket = requireBucket(c.env);
  let row: { created_at: string } | null = null;
  try {
    row = await c.env.DB.prepare("SELECT created_at FROM photos WHERE id = ? AND event_id = ?").bind(photoId, eventId).first();
  } catch (err) {
    if (!/no such table/.test(String(err))) throw err;
  }
  if (!row) throw new HttpError(404, "Photo introuvable", "Photo not found", "Fotoğraf bulunamadı");
  const obj = await bucket.get(photoKey(eventId, photoId, !!c.req.query("thumb")));
  if (!obj) throw new HttpError(404, "Photo introuvable", "Photo not found", "Fotoğraf bulunamadı");
  const headers: Record<string, string> = {
    "Content-Type": obj.httpMetadata?.contentType || "image/jpeg",
    "Cache-Control": "private, max-age=31536000, immutable", // a photo never changes
    "X-Content-Type-Options": "nosniff",
  };
  if (c.req.query("download")) {
    const ext = headers["Content-Type"] === "image/webp" ? "webp" : "jpg";
    headers["Content-Disposition"] = `attachment; filename="photo-${row.created_at.replace(/\D/g, "").slice(0, 14)}-${photoId}.${ext}"`;
  }
  return new Response(obj.body, { headers });
});

// ---------- pictures in comments ----------
// A guest attaches photos or GIFs from their phone to a comment. The browser shrinks photos
// (about 1600px JPEG); GIFs are kept as they are so they still move. Files go to the same
// R2 bucket as the album, under <event>/c/<id>, and the comment carries an "[img:ID:WxH]"
// line, so there is no table: deleting the comment (or the event) deletes the file.

const COMMENT_IMAGE_TYPES = ["image/jpeg", "image/webp", "image/gif"];
const COMMENT_IMAGE_MAX_BYTES = { "image/gif": 4_000_000, default: 2_000_000 };
const commentImageKey = (eventId: string, id: string) => `${eventId}/c/${id}`;

// Every comment picture of an event: its key, who uploaded it, when (ms).
async function listCommentImages(bucket: R2Bucket, eventId: string) {
  const all: { key: string; guest: string | undefined; uploaded: number }[] = [];
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix: `${eventId}/c/`, cursor, limit: 1000, include: ["customMetadata"] });
    for (const o of page.objects) all.push({ key: o.key, guest: o.customMetadata?.guest, uploaded: o.uploaded.getTime() });
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return all;
}

// Among these pictures, the ones uploaded more than `graceMs` ago that no comment of the event names.
async function unusedCommentImages(db: D1Database, eventId: string, objects: { key: string; uploaded: number }[], graceMs: number): Promise<string[]> {
  const nowMs = Date.now();
  if (!objects.some((o) => o.uploaded < nowMs - graceMs)) return [];
  const { results } = await db.prepare("SELECT body FROM comments WHERE event_id = ? AND body LIKE '%[img:%'").bind(eventId).all<{ body: string }>();
  return orphanCommentImages(objects, results.map((r) => r.body), nowMs, graceMs);
}

// Each file remembers who uploaded it (customMetadata.guest). A comment may only carry
// pictures its author uploaded, so naming someone else's picture can't get it deleted.
async function requireOwnImages(env: Env, eventId: string, ids: string[], guestId: string) {
  if (!ids.length) return;
  if (ids.length > 10) throw new HttpError(400, "Trop d'images dans ce commentaire", "Too many images in this comment", "Bu yorumda çok fazla görsel var");
  const bucket = requireBucket(env);
  const heads = await Promise.all(ids.map((id) => bucket.head(commentImageKey(eventId, id))));
  if (heads.some((h) => h?.customMetadata?.guest !== guestId)) throw new HttpError(400, "Image introuvable", "Image not found", "Görsel bulunamadı");
}

// Deletes the files of a comment being deleted or edited: only those its author uploaded,
// or whose uploader is gone (a duplicate merged into the author).
async function deleteCommentImages(env: Env, eventId: string, ids: string[], authorId: string) {
  if (!ids.length || !env.PHOTOS) return;
  const keys: string[] = [];
  for (const id of ids.slice(0, 20)) {
    const key = commentImageKey(eventId, id);
    const uploader = (await env.PHOTOS.head(key))?.customMetadata?.guest;
    if (uploader === undefined) continue;
    const other = uploader !== authorId && (await env.DB.prepare("SELECT 1 FROM guests WHERE id = ? AND event_id = ?").bind(uploader, eventId).first());
    if (!other) keys.push(key);
  }
  if (keys.length) await env.PHOTOS.delete(keys);
}

const COMMENT_IMAGES_PER_HOUR = 60; // per guest
const COMMENT_IMAGES_PER_EVENT = 3000;
const COMMENT_IMAGE_GRACE_MS = 3_600_000; // a picture uploaded this long ago and still in no comment is an orphan

// Enforces the limits above, and cleans up this guest's pictures that never made it into
// a comment (uploaded over an hour ago, named by no comment).
async function checkCommentImageQuota(c: Context<App>, bucket: R2Bucket, eventId: string, guestId: string) {
  const all = await listCommentImages(bucket, eventId);
  let total = all.length;
  const mine = all.filter((o) => o.guest === guestId);
  const recent = mine.filter((o) => o.uploaded >= Date.now() - COMMENT_IMAGE_GRACE_MS).length;
  const orphans = await unusedCommentImages(c.env.DB, eventId, mine, COMMENT_IMAGE_GRACE_MS);
  if (orphans.length) c.executionCtx.waitUntil(bucket.delete(orphans));
  total -= orphans.length;
  if (recent >= COMMENT_IMAGES_PER_HOUR) throw new HttpError(429, "Ça fait beaucoup d'images ! Réessayez dans un moment", "That's a lot of images! Try again in a bit", "Çok fazla görsel oldu! Biraz sonra tekrar deneyin");
  if (total >= COMMENT_IMAGES_PER_EVENT) throw new HttpError(409, "Cet événement a atteint le nombre maximum d'images", "This event has reached the maximum number of images", "Bu etkinlik en fazla görsel sayısına ulaştı");
}

// Upload one picture (raw bytes, Content-Type image/jpeg|webp|gif). Returns its id.
app.post("/parties/:id/comment-images", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  const bucket = requireBucket(c.env);
  await throttle(c, "upload", me.id);
  await checkCommentImageQuota(c, bucket, event.id, me.id);
  const mime = (c.req.header("Content-Type") ?? "").split(";")[0].trim();
  if (!COMMENT_IMAGE_TYPES.includes(mime)) throw new HttpError(415, "Format non pris en charge (photo ou GIF)", "Unsupported format (photo or GIF)", "Desteklenmeyen biçim (fotoğraf veya GIF)");
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  const max = mime === "image/gif" ? COMMENT_IMAGE_MAX_BYTES["image/gif"] : COMMENT_IMAGE_MAX_BYTES.default;
  if (bytes.byteLength === 0) throw new HttpError(400, "Image vide", "Empty image", "Görsel boş");
  if (bytes.byteLength > max) throw new HttpError(413, `Image trop lourde (${Math.round(max / 1_000_000)} Mo max)`, `Image too large (${Math.round(max / 1_000_000)} MB max)`, `Görsel çok büyük (en fazla ${Math.round(max / 1_000_000)} MB)`);
  const ok = mime === "image/gif" ? String.fromCharCode(...bytes.slice(0, 4)) === "GIF8" : looksLikeImage(bytes, mime);
  if (!ok) throw new HttpError(415, "Ce fichier n'est pas une image", "This file isn't an image", "Bu dosya bir görsel değil");
  const id = randomId(12);
  await bucket.put(commentImageKey(event.id, id), bytes, {
    httpMetadata: { contentType: mime },
    customMetadata: { guest: me.id },
  });
  return c.json({ id }, 201);
});

// The picture itself, usable from an <img> tag (random ids, like album photos).
app.get("/parties/:id/comment-images/:imageId", async (c) => {
  const imageId = c.req.param("imageId");
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(imageId)) throw new HttpError(404, "Image introuvable", "Image not found", "Görsel bulunamadı");
  const obj = await requireBucket(c.env).get(commentImageKey(c.req.param("id"), imageId));
  if (!obj) throw new HttpError(404, "Image introuvable", "Image not found", "Görsel bulunamadı");
  return new Response(obj.body, {
    headers: {
      "Content-Type": obj.httpMetadata?.contentType || "image/jpeg",
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

// Authors delete their own photos; hosts delete any.
app.delete("/parties/:id/photos/:photoId", async (c) => {
  const db = c.env.DB;
  const event = await getEvent(db, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  const bucket = requireBucket(c.env);
  const photoId = c.req.param("photoId");
  const row = await db.prepare("SELECT guest_id FROM photos WHERE id = ? AND event_id = ?").bind(photoId, event.id).first<{ guest_id: string }>();
  if (!row) throw new HttpError(404, "Photo introuvable", "Photo not found", "Fotoğraf bulunamadı");
  if (row.guest_id !== me.id && me.is_host !== 1) throw new HttpError(403, "Vous ne pouvez supprimer que vos propres photos", "You can only delete your own photos", "Yalnızca kendi fotoğraflarınızı silebilirsiniz");
  await db.prepare("DELETE FROM photos WHERE id = ?").bind(photoId).run();
  await bucket.delete([photoKey(event.id, photoId), photoKey(event.id, photoId, true)]);
  return c.json({ photos: await photosStatus(c.env, event, me) });
});

// Host setting: { partyDayOnly: true } keeps the album closed to guests until the day of the party.
app.put("/parties/:id/photos-settings", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  if (me.is_host !== 1) throw new HttpError(403, "Seul l'hôte peut changer les réglages de l'album", "Only the host can change the album settings", "Albüm ayarlarını yalnızca ev sahibi değiştirebilir");
  const partyDayOnly = (await body(c)).partyDayOnly;
  if (typeof partyDayOnly !== "boolean") throw new HttpError(400, "partyDayOnly doit être vrai ou faux", "partyDayOnly must be true or false", "partyDayOnly true veya false olmalı");
  await c.env.DB.prepare("UPDATE events SET photos_party_day = ?, updated_at = datetime('now') WHERE id = ?")
    .bind(partyDayOnly ? 1 : 0, event.id)
    .run();
  return c.json(await fullEvent(c.env, event, me));
});

// ---------- Spotify: guests add songs to the host's playlist ----------
// The host connects their Spotify account once (OAuth). Guests then search and
// add tracks through our API, which calls Spotify with the host's token, so
// guests need no Spotify account.

type SpotifyLink = {
  event_id: string;
  guest_id: string;
  playlist_id: string;
  account_name: string;
  access_token: string;
  refresh_token: string;
  expires_at: number;
};
type SongRow = { id: string; guest_id: string; name: string; track_id: string; title: string; artists: string; image: string; created_at: string };

const SPOTIFY_SCOPES = "playlist-modify-public playlist-modify-private playlist-read-private playlist-read-collaborative";
const spotifyApi = (env: Env) => env.SPOTIFY_API_URL || "https://api.spotify.com/v1";
const spotifyAccounts = (env: Env) => env.SPOTIFY_ACCOUNTS_URL || "https://accounts.spotify.com";
const spotifyEnabled = (env: Env) => !!(env.SPOTIFY_CLIENT_ID && env.SPOTIFY_CLIENT_SECRET);
const now = () => Math.floor(Date.now() / 1000);
const STATE_COOKIE = "spotify_state";

function playlistIdFromUrl(url: string): string | null {
  const m = url.match(/^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?playlist\/([A-Za-z0-9]+)/);
  return m ? m[1] : null;
}

// Spotify tokens are encrypted in D1 (AES-GCM) with a key derived from the app's client
// secret, so a copy of the database alone doesn't give access to hosts' Spotify accounts.
async function tokenKey(env: Env): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`party-invite:spotify-tokens:${env.SPOTIFY_CLIENT_SECRET}`));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function seal(env: Env, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await tokenKey(env), new TextEncoder().encode(text)));
  return "enc:" + btoa(String.fromCharCode(...iv, ...data));
}

// Rows saved before encryption hold the token as is; they are sealed at the next refresh.
// "" when it can't be read (client secret changed): the host then has to reconnect.
async function unseal(env: Env, stored: string): Promise<string> {
  if (!stored.startsWith("enc:")) return stored;
  try {
    const bytes = Uint8Array.from(atob(stored.slice(4)), (ch) => ch.charCodeAt(0));
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, await tokenKey(env), bytes.slice(12));
    return new TextDecoder().decode(plain);
  } catch {
    return "";
  }
}

// The link with its tokens readable (they are sealed in the database).
async function getLink(env: Env, eventId: string) {
  const link = await env.DB.prepare("SELECT * FROM spotify_links WHERE event_id = ?").bind(eventId).first<SpotifyLink>();
  if (!link) return null;
  const legacy = !link.access_token.startsWith("enc:");
  link.access_token = await unseal(env, link.access_token);
  link.refresh_token = await unseal(env, link.refresh_token);
  if (legacy) await saveTokens(env, link);
  return link;
}

async function saveTokens(env: Env, link: SpotifyLink) {
  await env.DB.prepare("UPDATE spotify_links SET access_token = ?, refresh_token = ?, expires_at = ? WHERE event_id = ?")
    .bind(await seal(env, link.access_token), await seal(env, link.refresh_token), link.expires_at, link.event_id)
    .run();
}

async function listSongs(db: D1Database, eventId: string) {
  const { results } = await db
    .prepare(
      `SELECT s.id, s.guest_id, g.name, s.track_id, s.title, s.artists, s.image, s.created_at
       FROM song_adds s JOIN guests g ON g.id = s.guest_id
       WHERE s.event_id = ? ORDER BY s.created_at DESC, s.rowid DESC LIMIT 100`,
    )
    .bind(eventId)
    .all<SongRow>();
  return results.map((r) => ({
    id: r.id,
    trackId: r.track_id,
    title: r.title,
    artists: r.artists,
    image: r.image,
    addedBy: r.name,
    guestId: r.guest_id,
    createdAt: r.created_at,
  }));
}

async function spotifyStatus(env: Env, eventId: string) {
  if (!spotifyEnabled(env)) return { enabled: false, connected: false, accountName: "", songs: [] };
  const link = await getLink(env, eventId);
  return {
    enabled: true,
    connected: !!link,
    accountName: link?.account_name ?? "",
    songs: link ? await listSongs(env.DB, eventId) : [],
  };
}

async function tokenRequest(env: Env, params: Record<string, string>) {
  const res = await fetch(`${spotifyAccounts(env)}/api/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: "Basic " + btoa(`${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`),
    },
    body: new URLSearchParams(params),
  });
  if (!res.ok) {
    console.error("spotify token error", res.status, await res.text());
    return null;
  }
  return (await res.json()) as { access_token: string; refresh_token?: string; expires_in: number };
}

// Calls the Spotify API as the host, refreshing the access token when needed.
async function spotifyCall(env: Env, link: SpotifyLink, path: string, init: RequestInit = {}): Promise<Response> {
  const send = (token: string) =>
    fetch(spotifyApi(env) + path, {
      ...init,
      headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), Authorization: `Bearer ${token}` },
    });
  if (link.expires_at - 60 > now()) {
    const res = await send(link.access_token);
    if (res.status !== 401) return res;
  }
  const fresh = await tokenRequest(env, { grant_type: "refresh_token", refresh_token: link.refresh_token });
  if (!fresh) throw new HttpError(502, "La connexion Spotify a expiré. L'hôte doit reconnecter Spotify.", "The Spotify connection has expired. The host needs to reconnect Spotify.", "Spotify bağlantısının süresi doldu. Ev sahibinin Spotify'ı yeniden bağlaması gerekiyor.");
  link.access_token = fresh.access_token;
  link.expires_at = now() + fresh.expires_in;
  if (fresh.refresh_token) link.refresh_token = fresh.refresh_token;
  // During the OAuth callback the link isn't saved yet; this update is then a no-op.
  await saveTokens(env, link);
  return send(link.access_token);
}

async function requireLink(c: Context<App>, eventId: string) {
  if (!spotifyEnabled(c.env)) throw new HttpError(503, "Spotify n'est pas configuré sur ce site", "Spotify isn't set up on this site", "Spotify bu sitede ayarlanmamış");
  const link = await getLink(c.env, eventId);
  if (!link) throw new HttpError(409, "L'hôte n'a pas encore connecté Spotify", "The host hasn't connected Spotify yet", "Ev sahibi henüz Spotify'ı bağlamadı");
  return link;
}

type SpotifyTrack = { id: string; name: string; artists: { name: string }[]; album: { images: { url: string; width: number }[] } };
function trackSummary(t: SpotifyTrack) {
  const images = [...(t.album?.images ?? [])].sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  return {
    trackId: t.id,
    title: t.name,
    artists: t.artists.map((a) => a.name).join(", "),
    image: images[0]?.url ?? "",
  };
}

// Host starts connecting: we hand back Spotify's consent URL.
app.post("/parties/:id/spotify/connect", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  if (me.is_host !== 1) throw new HttpError(403, "Seul l'hôte peut connecter Spotify", "Only the host can connect Spotify", "Spotify'ı yalnızca ev sahibi bağlayabilir");
  if (!spotifyEnabled(c.env)) throw new HttpError(503, "Spotify n'est pas configuré sur ce site", "Spotify isn't set up on this site", "Spotify bu sitede ayarlanmamış");
  const state = randomId();
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM spotify_states WHERE created_at < ?").bind(now() - 900),
    c.env.DB.prepare("INSERT INTO spotify_states (state, event_id, guest_id, created_at) VALUES (?, ?, ?, ?)").bind(
      state,
      event.id,
      me.id,
      now(),
    ),
  ]);
  // Ties the consent link to this browser: the callback only accepts the state if the same
  // browser comes back with it, so the link is useless when sent to someone else.
  setCookie(c, STATE_COOKIE, state, { path: "/api/spotify", maxAge: 900, httpOnly: true, sameSite: "Lax", secure: new URL(c.req.url).protocol === "https:" });
  const url = new URL(`${spotifyAccounts(c.env)}/authorize`);
  url.search = new URLSearchParams({
    client_id: c.env.SPOTIFY_CLIENT_ID!,
    response_type: "code",
    redirect_uri: new URL("/api/spotify/callback", c.req.url).toString(),
    scope: SPOTIFY_SCOPES,
    state,
  }).toString();
  return c.json({ url: url.toString() });
});

// Spotify sends the host back here after they accept (or refuse).
app.get("/spotify/callback", async (c) => {
  const state = c.req.query("state") ?? "";
  const row = await c.env.DB.prepare("SELECT event_id, guest_id, created_at FROM spotify_states WHERE state = ?")
    .bind(state)
    .first<{ event_id: string; guest_id: string; created_at: number }>();
  if (!row || row.created_at < now() - 900) return c.redirect("/?spotify=expired");
  await c.env.DB.prepare("DELETE FROM spotify_states WHERE state = ?").bind(state).run();
  // A GET that writes (the playlist link, the Spotify connection), so the middleware doesn't see
  // it: move the event's revision on here, whichever way this ends.
  const back = async (result: string) => {
    await touchRev(c.env, row.event_id, true);
    return c.redirect(`/e/${row.event_id}?spotify=${result}`);
  };
  if (getCookie(c, STATE_COOKIE) !== state) return back("error"); // not the browser that started
  setCookie(c, STATE_COOKIE, "", { path: "/api/spotify", maxAge: 0 });

  const code = c.req.query("code");
  if (!code || c.req.query("error")) return back("cancelled");
  const tokens = await tokenRequest(c.env, {
    grant_type: "authorization_code",
    code,
    redirect_uri: new URL("/api/spotify/callback", c.req.url).toString(),
  });
  if (!tokens?.refresh_token) return back("error");

  const link: SpotifyLink = {
    event_id: row.event_id,
    guest_id: row.guest_id,
    playlist_id: "",
    account_name: "",
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    expires_at: now() + tokens.expires_in,
  };
  const meRes = await spotifyCall(c.env, link, "/me");
  if (meRes.status === 403) return back("not_allowed"); // account not in the app's User Management list
  if (!meRes.ok) return back("error");
  const profile = (await meRes.json()) as { id: string; display_name?: string };
  link.account_name = profile.display_name || profile.id;

  // Use the playlist already on the event if this account can edit it, otherwise create one.
  const event = await getEvent(c.env.DB, row.event_id);
  const existing = playlistIdFromUrl(event.playlist_url);
  if (existing) {
    const pl = await spotifyCall(c.env, link, `/playlists/${existing}?fields=owner(id),collaborative`);
    const info = pl.ok ? ((await pl.json()) as { owner?: { id: string }; collaborative?: boolean }) : null;
    if (info && (info.owner?.id === profile.id || info.collaborative)) link.playlist_id = existing;
    else return back("not_owner");
  } else {
    const created = await spotifyCall(c.env, link, "/me/playlists", {
      method: "POST",
      body: JSON.stringify({ name: event.title, public: true, description: "Playlist de la soirée, ajoutez vos chansons !" }),
    });
    if (!created.ok) return back("error");
    link.playlist_id = ((await created.json()) as { id: string }).id;
    await c.env.DB.prepare("UPDATE events SET playlist_url = ?, updated_at = datetime('now') WHERE id = ?")
      .bind(`https://open.spotify.com/playlist/${link.playlist_id}`, event.id)
      .run();
  }

  await c.env.DB.prepare(
    `INSERT OR REPLACE INTO spotify_links
       (event_id, guest_id, playlist_id, account_name, access_token, refresh_token, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(link.event_id, link.guest_id, link.playlist_id, link.account_name, await seal(c.env, link.access_token), await seal(c.env, link.refresh_token), link.expires_at)
    .run();
  return back("connected");
});

app.delete("/parties/:id/spotify", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  if (me.is_host !== 1) throw new HttpError(403, "Seul l'hôte peut déconnecter Spotify", "Only the host can disconnect Spotify", "Spotify bağlantısını yalnızca ev sahibi kesebilir");
  await c.env.DB.prepare("DELETE FROM spotify_links WHERE event_id = ?").bind(event.id).run();
  return c.json(await fullEvent(c.env, event, me));
});

app.get("/parties/:id/spotify/search", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  await throttle(c, "search", me.id);
  const q = str(c.req.query("q"), "q", 100, true);
  const link = await requireLink(c, event.id);
  const res = await spotifyCall(c.env, link, `/search?${new URLSearchParams({ q, type: "track", limit: "10", market: "FR" })}`);
  if (!res.ok) throw new HttpError(502, "La recherche Spotify ne répond pas, réessayez", "Spotify search isn't responding, try again", "Spotify araması yanıt vermiyor, tekrar deneyin");
  const data = (await res.json()) as { tracks?: { items: SpotifyTrack[] } };
  return c.json({ tracks: (data.tracks?.items ?? []).filter(Boolean).map(trackSummary) });
});

app.post("/parties/:id/spotify/songs", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  const trackId = str((await body(c)).trackId, "trackId", 40, true);
  if (!/^[A-Za-z0-9]{10,40}$/.test(trackId)) throw new HttpError(400, "Chanson invalide", "Invalid song", "Geçersiz şarkı");
  const link = await requireLink(c, event.id);

  const dup = await c.env.DB.prepare("SELECT 1 FROM song_adds WHERE event_id = ? AND track_id = ?").bind(event.id, trackId).first();
  if (dup) throw new HttpError(409, "Cette chanson est déjà dans la playlist", "This song is already in the playlist", "Bu şarkı zaten çalma listesinde");
  const recent = await c.env.DB.prepare(
    "SELECT COUNT(*) AS n FROM song_adds WHERE guest_id = ? AND created_at > datetime('now', '-1 hour')",
  )
    .bind(me.id)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= 30) throw new HttpError(429, "Ça fait beaucoup de chansons ! Réessayez plus tard", "That's a lot of songs! Try again later", "Çok fazla şarkı oldu! Daha sonra tekrar deneyin");

  // Look the track up ourselves rather than trusting the title sent by the browser.
  const t = await spotifyCall(c.env, link, `/tracks/${trackId}?market=FR`);
  if (t.status === 404 || t.status === 400) throw new HttpError(400, "Chanson introuvable", "Song not found", "Şarkı bulunamadı");
  if (!t.ok) throw new HttpError(502, "Spotify ne répond pas, réessayez", "Spotify isn't responding, try again", "Spotify yanıt vermiyor, tekrar deneyin");
  const track = trackSummary((await t.json()) as SpotifyTrack);

  const added = await spotifyCall(c.env, link, `/playlists/${link.playlist_id}/items`, {
    method: "POST",
    body: JSON.stringify({ uris: [`spotify:track:${trackId}`] }),
  });
  if (added.status === 403)
    throw new HttpError(502, "Spotify refuse l'ajout. L'hôte doit reconnecter Spotify avec le compte propriétaire de la playlist.", "Spotify refused to add it. The host needs to reconnect Spotify with the account that owns the playlist.", "Spotify şarkıyı eklemeyi reddetti. Ev sahibinin Spotify'ı çalma listesinin sahibi olan hesapla yeniden bağlaması gerekiyor.");
  if (!added.ok) throw new HttpError(502, "Spotify n'a pas pu ajouter la chanson, réessayez", "Spotify couldn't add the song, try again", "Spotify şarkıyı ekleyemedi, tekrar deneyin");

  await c.env.DB.prepare(
    "INSERT OR IGNORE INTO song_adds (id, event_id, guest_id, track_id, title, artists, image) VALUES (?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(randomId(9), event.id, me.id, trackId, track.title, track.artists, track.image)
    .run();
  return c.json({ songs: await listSongs(c.env.DB, event.id) }, 201);
});

// Takes a song added through the app out of the playlist: the guest who added it, or a host.
// Spotify removes a track by its URI, so every copy of it in the playlist goes. The app itself
// never adds a track twice (UNIQUE (event_id, track_id), and the 409 above), so that only matters
// when the host also put the same track in the playlist by hand in Spotify: that copy goes too.
// A track that is no longer in the playlist is a success for Spotify as well (200), so a song
// someone already removed in Spotify just leaves the list. The row is deleted only once Spotify
// has said yes: on any refusal or failure the song stays in the list and can be tried again.
// Uses the same permission as adding (playlist-modify-public / playlist-modify-private).
app.delete("/parties/:id/spotify/songs/:songId", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  const row = await c.env.DB.prepare("SELECT id, guest_id, track_id FROM song_adds WHERE id = ? AND event_id = ?")
    .bind(c.req.param("songId"), event.id)
    .first<{ id: string; guest_id: string; track_id: string }>();
  if (!row) throw new HttpError(404, "Chanson introuvable", "Song not found", "Şarkı bulunamadı");
  if (row.guest_id !== me.id && me.is_host !== 1)
    throw new HttpError(403, "Vous ne pouvez retirer que les chansons que vous avez ajoutées", "You can only remove the songs you added", "Yalnızca kendi eklediğiniz şarkıları kaldırabilirsiniz");
  if (!spotifyEnabled(c.env)) throw new HttpError(503, "Spotify n'est pas configuré sur ce site", "Spotify isn't set up on this site", "Spotify bu sitede ayarlanmamış");
  const link = await getLink(c.env, event.id);
  if (!link)
    throw new HttpError(409, "Spotify n'est plus connecté. L'hôte doit reconnecter Spotify pour retirer une chanson.", "Spotify is no longer connected. The host needs to reconnect Spotify to remove a song.", "Spotify artık bağlı değil. Şarkı kaldırmak için ev sahibinin Spotify'ı yeniden bağlaması gerekiyor.");

  const removed = await spotifyCall(c.env, link, `/playlists/${link.playlist_id}/items`, {
    method: "DELETE",
    body: JSON.stringify({ items: [{ uri: `spotify:track:${row.track_id}` }] }),
  });
  if (removed.status === 403)
    throw new HttpError(502, "Spotify refuse le retrait. L'hôte doit reconnecter Spotify avec le compte propriétaire de la playlist.", "Spotify refused to remove it. The host needs to reconnect Spotify with the account that owns the playlist.", "Spotify şarkıyı kaldırmayı reddetti. Ev sahibinin Spotify'ı çalma listesinin sahibi olan hesapla yeniden bağlaması gerekiyor.");
  if (!removed.ok) {
    console.error("spotify remove error", removed.status);
    throw new HttpError(502, "Spotify n'a pas pu retirer la chanson, réessayez", "Spotify couldn't remove the song, try again", "Spotify şarkıyı kaldıramadı, tekrar deneyin");
  }
  await c.env.DB.prepare("DELETE FROM song_adds WHERE id = ?").bind(row.id).run();
  return c.json({ songs: await listSongs(c.env.DB, event.id) });
});

// ---------- add to calendar (.ics) ----------
// Phones open a calendar file best from a real link (iOS shows its "add to calendar" sheet for
// a text/calendar page, not for a file made in the page), and a link can't carry the
// Authorization header. So the app first asks for a ticket with the guest token, then sends the
// browser to the file with that ticket in the URL. A ticket is random, tied to one event, good
// for two minutes and a few downloads (some browsers and download managers ask twice), and it
// is not the guest token: it can't open the event or do anything else. Only its hash is kept,
// in rate_limits (bucket = when it ends, count = downloads so far), so no schema change.

const CALENDAR_TICKET_SECONDS = 120;
const CALENDAR_TICKET_USES = 5;
const calendarTicketKey = async (eventId: string, ticket: string) => `ics:${(await sha256(`${eventId}:${ticket}`)).slice(0, 40)}`;

app.post("/parties/:id/calendar", async (c) => {
  const event = await getEvent(c.env.DB, c.req.param("id"));
  const me = await requireGuest(c, event.id);
  await throttle(c, "calendar", me.id); // also makes sure rate_limits exists
  const ticket = randomId(24);
  await c.env.DB.prepare("INSERT INTO rate_limits (key, bucket, count) VALUES (?, ?, 0)")
    .bind(await calendarTicketKey(event.id, ticket), Math.floor(Date.now() / 1000) + CALENDAR_TICKET_SECONDS)
    .run();
  return c.json({ url: `/api/parties/${encodeURIComponent(event.id)}/calendar.ics?ticket=${ticket}`, expiresIn: CALENDAR_TICKET_SECONDS }, 201);
});

app.get("/parties/:id/calendar.ics", async (c) => {
  const refused = new HttpError(403, "Ce lien de calendrier a expiré. Rouvrez l'événement et réessayez.", "This calendar link has expired. Open the event again and retry.", "Bu takvim bağlantısının süresi doldu. Etkinliği yeniden açıp tekrar deneyin.");
  const ticket = c.req.query("ticket") ?? "";
  if (!/^[\w-]{20,64}$/.test(ticket)) throw refused;
  const event = await getEvent(c.env.DB, c.req.param("id"));
  let used: { count: number } | null = null;
  try {
    used = await c.env.DB.prepare("UPDATE rate_limits SET count = count + 1 WHERE key = ? AND bucket >= ? AND count < ? RETURNING count")
      .bind(await calendarTicketKey(event.id, ticket), Math.floor(Date.now() / 1000), CALENDAR_TICKET_USES)
      .first<{ count: number }>();
  } catch (err) {
    if (!String(err).includes("no such table")) throw err;
  }
  if (!used) throw refused;
  const ics = buildIcs(event, `${new URL(c.req.url).origin}/e/${encodeURIComponent(event.id)}`);
  if (!ics) throw new HttpError(404, "Introuvable", "Not found", "Bulunamadı");
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      // inline: iOS then offers to add the event instead of saving a file; the name is for browsers that download it.
      "Content-Disposition": `inline; filename="${icsFileName(event.title)}"`,
      "Cache-Control": "private, no-store",
    },
  });
});

// ---------- site settings the pages need ----------
// Public, nothing secret: what the privacy page says about how long events are kept comes from
// here, so the page states exactly what the nightly housekeeping does (same retentionSetting).
app.get("/config", (c) => {
  const contact = typeof c.env.CONTACT_EMAIL === "string" ? c.env.CONTACT_EMAIL.trim() : "";
  return c.json(
    {
      retentionDays: retentionSetting(c.env.RETENTION_DAYS).days, // 0 = events are kept until their creator deletes them
      retentionGraceDays: RETENTION_GRACE_DAYS,
      contactEmail: contact.length <= 100 && /^[^\s@<>"'&]+@[^\s@<>"'&]+\.[^\s@<>"'&]+$/.test(contact) ? contact : "",
    },
    200,
    { "Cache-Control": "public, max-age=300" },
  );
});

// ---------- the site owner's dashboard ----------
// Which events exist and how much is stored: titles, dates and counts only (src/admin.ts says
// what never goes out). Off (404, like any unknown path) unless the ADMIN_TOKEN secret is set;
// then it wants that key as a Bearer token. Every key tried counts against the IP's quota, the
// right one included, so being over the quota never tells a right key from a wrong one.
app.get("/admin/dashboard", async (c) => {
  const key = adminKey(c.env.ADMIN_TOKEN);
  if (!key) return c.notFound();
  const auth = c.req.header("Authorization") ?? "";
  const given = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!given) throw new HttpError(401, "Clé d'administration requise", "Admin key required", "Yönetici anahtarı gerekli");
  await throttle(c, "admin", clientIp(c));
  // Hashes are compared, so neither the key's length nor its content shows in the timing.
  if (!sameText(await sha256(given), await sha256(key))) throw new HttpError(401, "Clé d'administration refusée", "Admin key refused", "Yönetici anahtarı reddedildi");
  const contact = typeof c.env.CONTACT_EMAIL === "string" ? c.env.CONTACT_EMAIL.trim() : "";
  const report = await adminDashboard(c.env.DB, c.env.PHOTOS, todayInParis(), Date.now(), {
    retentionDays: retentionSetting(c.env.RETENTION_DAYS).days,
    retentionGraceDays: RETENTION_GRACE_DAYS,
    spotify: spotifyEnabled(c.env),
    gifs: !!c.env.GIPHY_API_KEY,
    photos: !!c.env.PHOTOS,
    contact: !!contact,
  });
  return c.json(report, 200, { "Cache-Control": "private, no-store" });
});

app.notFound((c) => c.json({ error: say(c, "Introuvable", "Not found", "Bulunamadı") }, 404));

app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: say(c, err.message, err.en, err.tr) }, err.status);
  console.error(err);
  return c.json({ error: say(c, "Une erreur est survenue", "Something went wrong", "Bir hata oluştu") }, 500);
});

// ---------- link previews (Open Graph) for /e/<event id> ----------
// Chat apps (WhatsApp, iMessage, Instagram…) read the tags from the HTML without running the
// app, so the Worker answers /e/* itself (`run_worker_first` in wrangler.jsonc): it takes the
// usual shell (public/index.html) from the assets binding and fills in the tags that are
// already there. Only what the join screen shows to anyone with the link goes in: title, date,
// time, host name and background picture. The headers of the shell (public/_headers) are kept.

type PageLang = "fr" | "en" | "tr";
const SITE_NAME = "Party Invite";
const OG_LOCALES: Record<PageLang, string> = { fr: "fr_FR", en: "en_GB", tr: "tr_TR" };

// Crawlers don't send the app's `X-Lang`: French unless `Accept-Language` puts English or
// Turkish ahead of French (highest q wins, the first listed on a tie).
function pageLang(req: Request): PageLang {
  const asked = req.headers.get("X-Lang");
  if (asked === "en" || asked === "tr" || asked === "fr") return asked;
  let best: PageLang = "fr";
  let bestQ = 0;
  for (const part of (req.headers.get("Accept-Language") || "").split(",")) {
    const [tag, ...params] = part.trim().toLowerCase().split(";");
    const lang = tag.split("-")[0];
    if (lang !== "fr" && lang !== "en" && lang !== "tr") continue;
    const qParam = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
    const q = qParam ? Number(qParam.slice(2)) : 1;
    if (q > bestQ) [best, bestQ] = [lang, q]; // NaN and 0 never win
  }
  return best;
}

// "samedi 1 juin 2030 · 20:00", like formatWhen in public/app.js. The stored date and time are
// already Paris wall-clock values, so they are formatted as they are (UTC in, UTC out).
function formatWhen(date: string, time: string, lang: PageLang): string {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return "";
  const day = new Intl.DateTimeFormat(lang, {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: Number(todayInParis().slice(0, 4)) === y ? undefined : "numeric",
  }).format(new Date(Date.UTC(y, m - 1, d)));
  if (!/^\d{1,2}:\d{2}/.test(time || "")) return day;
  const [hh, mm] = time.split(":").map(Number);
  const hour = new Intl.DateTimeFormat(lang, { timeZone: "UTC", hour: "numeric", minute: "2-digit" }).format(new Date(Date.UTC(2000, 0, 1, hh, mm)));
  return `${day} · ${hour}`;
}

type PageTags = { title: string; ogTitle: string; description: string; url: string; image: string; imageSize: boolean; lang: PageLang };

// Tags for one event, or null when there is no such event (or the database can't be read).
async function eventTags(env: Env, id: string, origin: string, lang: PageLang): Promise<PageTags | null> {
  try {
    const event = await env.DB.prepare("SELECT id, title, date, time, MAX(background_version, 0) AS background_version FROM events WHERE id = ?")
      .bind(id)
      .first<{ id: string; title: string; date: string; time: string; background_version: number }>();
    if (!event) return null;
    const hosts = await env.DB.prepare("SELECT name FROM guests WHERE event_id = ? AND is_host = 1 ORDER BY created_at").bind(event.id).all<{ name: string }>();
    const names = hosts.results.map((h) => h.name).join({ fr: " et ", en: " and ", tr: " ve " }[lang]);
    const by = names && { fr: `Invitation de ${names}`, en: `Invitation from ${names}`, tr: `Davet eden: ${names}` }[lang];
    const fallback = { fr: "Vous êtes invité·e !", en: "You're invited!", tr: "Davetlisiniz!" }[lang];
    return {
      title: `${event.title} · ${SITE_NAME}`,
      ogTitle: event.title,
      description: [formatWhen(event.date, event.time, lang), by].filter(Boolean).join(" — ") || fallback,
      url: `${origin}/e/${encodeURIComponent(event.id)}`,
      // The background picture is public (GET /api/parties/:id/background); ?v= changes with the picture.
      image: event.background_version ? `${origin}/api/parties/${encodeURIComponent(event.id)}/background?v=${event.background_version}` : `${origin}${DEFAULT_SHARE_IMAGE}`,
      imageSize: !event.background_version, // only the default picture's size is known
      lang,
    };
  } catch (err) {
    console.error(err);
    return null;
  }
}

const DEFAULT_SHARE_IMAGE = "/share.png"; // 1200×630, see public/index.html

async function eventPage(req: Request, env: Env, id: string): Promise<Response> {
  const url = new URL(req.url);
  // The shell with its headers from public/_headers. A fresh GET: no conditional headers, no cookies.
  const shell = await env.ASSETS.fetch(new Request(new URL("/", url), { headers: { Accept: "text/html" } }));
  if (!shell.ok || !(shell.headers.get("Content-Type") || "").includes("text/html")) return shell;

  const lang = pageLang(req);
  const tags = await eventTags(env, id, url.origin, lang);
  // Titles and names are typed by people: everything is escaped here and inserted as ready HTML,
  // so nothing can break out of its attribute or tag.
  const esc = (text: string) => text.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch] ?? "&#39;");
  const og = (property: string, value: string) => ({
    element: (el: Element) => void el.replace(`<meta property="${property}" content="${esc(value)}">`, { html: true }),
  });
  let rewriter = new HTMLRewriter()
    // Event links are private: keep them out of search engines (preview crawlers don't mind).
    .on("head", { element: (el) => void el.append('<meta name="robots" content="noindex">\n', { html: true }) })
    .on('meta[property="og:image"]', og("og:image", tags?.image ?? `${url.origin}${DEFAULT_SHARE_IMAGE}`))
    .on('meta[property="og:url"]', og("og:url", tags?.url ?? `${url.origin}/`));
  if (tags) {
    rewriter = rewriter
      .on("title", { element: (el) => void el.setInnerContent(esc(tags.title), { html: true }) })
      .on('meta[name="description"]', {
        element: (el) => void el.replace(`<meta name="description" content="${esc(tags.description)}">`, { html: true }),
      })
      .on('meta[property="og:title"]', og("og:title", tags.ogTitle))
      .on('meta[property="og:description"]', og("og:description", tags.description))
      .on('meta[property="og:locale"]', og("og:locale", OG_LOCALES[tags.lang]));
    if (!tags.imageSize) {
      rewriter = rewriter
        .on('meta[property="og:image:width"]', { element: (el) => void el.remove() })
        .on('meta[property="og:image:height"]', { element: (el) => void el.remove() });
    }
  }
  const res = rewriter.transform(shell);
  const headers = new Headers(res.headers); // keeps the CSP and friends
  headers.delete("ETag"); // the shell's ETag doesn't describe this page
  headers.delete("Content-Length");
  headers.set("Cache-Control", "no-cache"); // title edits and app updates show up at once
  headers.set("Vary", "Accept-Language, X-Lang");
  return new Response(req.method === "HEAD" ? null : res.body, { status: 200, headers });
}

// ---------- nightly housekeeping (Cron Trigger, see "triggers" in wrangler.jsonc) ----------
// 1. Always: rows that are expired by the rules the routes already apply (old rate-limit windows,
//    used-up or expired calendar tickets, Spotify consent states older than 15 minutes).
// 2. Event retention, only when RETENTION_DAYS is set: events whose date is more than that many
//    days in the past are deleted with deleteEvent, the owner's "delete the event". While it is
//    off, the run only counts what RETENTION_PREVIEW_DAYS would delete.
// 3. Always: comment pictures that no comment names a day after their upload, for a few events
//    picked at random each night (the same rule as checkCommentImageQuota, with a longer wait).
// Every step stands alone: a missing table or a failure is noted and the next step still runs.
// The log line holds counts only: no title, no name, no event id (an event's id is its link).

const ORPHAN_SWEEP_EVENTS = 10; // events whose comment pictures are checked per run
const ORPHAN_SWEEP_GRACE_MS = 24 * 3_600_000;

type HousekeepingReport = Record<string, number | string>;

const sqlTime = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace("T", " "); // as D1's datetime('now')

// The events eventIsDue would accept, oldest first. `days` must come from retentionSetting.
const DUE_WHERE = "date(date) IS date AND date < ?1 AND updated_at < ?2";
function dueBindings(days: number, nowMs: number): [string, string] | null {
  const before = daysBefore(todayInParis(), days);
  return before ? [before, sqlTime(nowMs - RETENTION_GRACE_DAYS * 86_400_000)] : null;
}

async function deleteOldEvents(env: Env, days: number, nowMs: number, report: HousekeepingReport) {
  const bind = dueBindings(days, nowMs);
  if (!bind) return;
  const { results } = await env.DB.prepare(`SELECT id, date, updated_at FROM events WHERE ${DUE_WHERE} ORDER BY date, id LIMIT ?3`)
    .bind(...bind, RETENTION_BATCH)
    .all<{ id: string; date: string; updated_at: string }>();
  const today = todayInParis();
  let deleted = 0;
  let failed = 0;
  for (const event of results) {
    if (!eventIsDue(event, days, today, nowMs)) continue; // the rule itself has the last word
    try {
      await deleteEvent(env, event.id);
      deleted++;
    } catch (err) {
      failed++;
      console.error("housekeeping: an event could not be deleted", String(err));
    }
  }
  report.eventsDeleted = deleted;
  if (failed) report.eventsFailed = failed;
  if (results.length === RETENTION_BATCH) report.moreEventsNextRun = "yes";
}

async function sweepCommentImages(env: Env, report: HousekeepingReport) {
  const bucket = env.PHOTOS;
  if (!bucket) return;
  const { results } = await env.DB.prepare("SELECT id FROM events ORDER BY random() LIMIT ?").bind(ORPHAN_SWEEP_EVENTS).all<{ id: string }>();
  let removed = 0;
  for (const { id } of results) {
    const orphans = await unusedCommentImages(env.DB, id, await listCommentImages(bucket, id), ORPHAN_SWEEP_GRACE_MS);
    for (let i = 0; i < orphans.length; i += 1000) await bucket.delete(orphans.slice(i, i + 1000));
    removed += orphans.length;
  }
  report.orphanPicturesDeleted = removed;
}

async function housekeeping(env: Env): Promise<HousekeepingReport> {
  const nowMs = Date.now();
  const nowS = Math.floor(nowMs / 1000);
  const report: HousekeepingReport = {};
  const step = async (name: string, run: () => Promise<void>) => {
    try {
      await run();
    } catch (err) {
      const text = String(err);
      report[name] = text.includes("no such table") ? "no table" : "failed";
      if (!text.includes("no such table")) console.error(`housekeeping: ${name} failed`, text);
    }
  };

  // Rate-limit windows that ended over two hours ago (as throttle does now and then), and
  // calendar tickets past their time (calendar.ics refuses them from that second on).
  await step("rateLimitRowsDeleted", async () => {
    const res = await env.DB.prepare("DELETE FROM rate_limits WHERE bucket < ?1 OR (key LIKE 'ics:%' AND bucket < ?2)").bind(nowS - 7200, nowS).run();
    report.rateLimitRowsDeleted = res.meta.changes ?? 0;
  });
  // Spotify consent links: the callback refuses a state older than 15 minutes.
  await step("spotifyStatesDeleted", async () => {
    const res = await env.DB.prepare("DELETE FROM spotify_states WHERE created_at < ?").bind(nowS - 900).run();
    report.spotifyStatesDeleted = res.meta.changes ?? 0;
  });

  const retention = retentionSetting(env.RETENTION_DAYS);
  report.retentionDays = retention.days || "off";
  if (retention.refused) {
    report.retentionRefused = retention.refused;
    console.warn(`housekeeping: RETENTION_DAYS is refused (${retention.refused}); automatic deletion of events stays off`);
  }
  if (retention.days) await step("eventsDeleted", () => deleteOldEvents(env, retention.days, nowMs, report));
  else {
    // Off: only say how many events a year's retention would delete, so the effect is known before it is switched on.
    await step("eventsOlderThanPreview", async () => {
      const bind = dueBindings(RETENTION_PREVIEW_DAYS, nowMs);
      if (!bind) return;
      const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM events WHERE ${DUE_WHERE}`).bind(...bind).first<{ n: number }>();
      report.previewDays = RETENTION_PREVIEW_DAYS;
      report.eventsOlderThanPreview = row?.n ?? 0;
    });
  }

  await step("orphanPicturesDeleted", () => sweepCommentImages(env, report));

  console.log("housekeeping", JSON.stringify(report));
  return report;
}

export default {
  // The Cron Trigger. Awaited, so the run counts as failed in the dashboard when it throws.
  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    await housekeeping(env);
  },
  fetch(req: Request, env: Env, ctx: ExecutionContext): Response | Promise<Response> {
    const path = new URL(req.url).pathname;
    if (path.startsWith("/api/")) return app.fetch(req, env, ctx);
    const event = /^\/e\/([^/]+)\/?$/.exec(path);
    if (event && (req.method === "GET" || req.method === "HEAD")) {
      let id = event[1];
      try { id = decodeURIComponent(id); } catch { /* keep as is: it won't match an event */ }
      // Whatever goes wrong with the tags, the page itself must still open.
      return eventPage(req, env, id).catch((err) => {
        console.error(err);
        return env.ASSETS.fetch(req);
      });
    }
    return env.ASSETS.fetch(req); // anything else: the static app, as before
  },
} satisfies ExportedHandler<Env>;
