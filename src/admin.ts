// The site owner's dashboard: which events exist and how much of what the site stores.
// Served by GET /api/admin/dashboard (src/index.ts) to whoever holds the ADMIN_TOKEN secret,
// shown by the page /admin (renderAdmin in public/app.js).
//
// What goes out is deliberately narrow, and the privacy page says so (CLAIM see-admin in
// public/app.js): per event its title, date, time, two timestamps and counts. NEVER an event
// id (an event's id is its link), a guest's name, an address, a description, a comment, a
// song, a list item, a token hash or a file key. scripts/smoke-admin.mjs checks that.
//
// No import in this file: scripts/test-admin.mjs loads it directly to check the rules.

// ---------- the key ----------
// OFF unless the `ADMIN_TOKEN` secret holds at least ADMIN_KEY_MIN characters: a short key
// could be guessed, so it is refused and the dashboard stays off (404, as if it didn't exist).
export const ADMIN_KEY_MIN = 20;
export const ADMIN_KEY_MAX = 200;

export function adminKey(raw: unknown): string {
  const key = typeof raw === "string" ? raw.trim() : "";
  return key.length >= ADMIN_KEY_MIN && key.length <= ADMIN_KEY_MAX ? key : "";
}

// Same text? Takes the same time wherever the first difference is.
export function sameText(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

// ---------- files ----------
// What a key of the R2 bucket is: "<event>/<photo>" and "<event>/<photo>.thumb" (the album),
// "<event>/c/<picture>" (pictures in comments). Anything else is counted apart.
export type FileKind = "photo" | "thumb" | "commentPicture" | "other";

export function fileKind(key: string): FileKind {
  const parts = key.split("/");
  if (parts.some((p) => !p)) return "other";
  if (parts.length === 3 && parts[1] === "c") return "commentPicture";
  if (parts.length === 2) return parts[1].endsWith(".thumb") ? "thumb" : "photo";
  return "other";
}

// ---------- the report ----------

export const ADMIN_UPCOMING_MAX = 100; // events of today and later listed, soonest first
export const ADMIN_PAST_MAX = 50; // past events listed, most recent first
export const ADMIN_FILE_PAGES = 10; // bucket pages read (1000 files each) before giving up counting

// Tables whose rows carry a text `created_at` (UTC, "YYYY-MM-DD HH:MM:SS"): what was added lately.
const ACTIVITY: [kind: string, table: string][] = [
  ["events", "events"],
  ["guests", "guests"],
  ["comments", "comments"],
  ["reactions", "comment_likes"],
  ["photos", "photos"],
  ["songs", "song_adds"],
  ["items", "checklist_items"],
];

export type AdminEvent = {
  title: string;
  date: string;
  time: string;
  createdAt: string;
  lastActivity: string;
  guests: number;
  going: number;
  maybe: number;
  notGoing: number;
  comments: number;
  photos: number;
  songs: number;
  items: number;
};

export type AdminSettings = { retentionDays: number; retentionGraceDays: number; spotify: boolean; gifs: boolean; photos: boolean; contact: boolean };

const sqlTime = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace("T", " "); // as D1's datetime('now')
const plainName = (name: string) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(name);

// `today` is the day in Paris (YYYY-MM-DD), like the event dates.
export async function adminDashboard(db: D1Database, bucket: R2Bucket | undefined, today: string, nowMs: number, settings: AdminSettings) {
  // Tables are looked up rather than assumed: the Worker runs before a migration is applied
  // (a missing table counts as empty), and a table added later shows up here by itself.
  const listed = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all<{ name: string }>();
  const names = listed.results.map((r) => r.name).filter((n) => plainName(n) && !/^(sqlite_|_cf_|d1_)/.test(n));
  const has = (table: string) => names.includes(table);

  const rowCounts = names.length
    ? await db.prepare(`SELECT ${names.map((n) => `(SELECT COUNT(*) FROM "${n}") AS "${n}"`).join(", ")}`).first<Record<string, number>>()
    : null;
  const tables = names.map((name) => ({ name, rows: rowCounts?.[name] ?? 0 }));

  const split = await db
    .prepare("SELECT COUNT(*) AS total, COALESCE(SUM(date = ?1), 0) AS today, COALESCE(SUM(date > ?1), 0) AS upcoming, COALESCE(SUM(date < ?1), 0) AS past FROM events")
    .bind(today)
    .first<{ total: number; today: number; upcoming: number; past: number }>();

  // One line per event: its title, when it is, and counts. The id is used to count and is not selected.
  const count = (table: string, where = "") => (has(table) ? `(SELECT COUNT(*) FROM ${table} x WHERE x.event_id = e.id${where})` : "0");
  const latest = (table: string) => (has(table) ? `COALESCE((SELECT MAX(x.created_at) FROM ${table} x WHERE x.event_id = e.id), '')` : "''");
  const eventLines = (where: string, order: string, limit: number) =>
    db
      .prepare(
        `SELECT e.title, e.date, e.time, e.created_at,
           MAX(e.updated_at, ${latest("guests")}, ${latest("comments")}, ${latest("photos")}, ${latest("song_adds")}, ${latest("checklist_items")}) AS last_activity,
           ${count("guests")} AS guests,
           ${count("guests", " AND x.rsvp = 'going'")} AS going,
           ${count("guests", " AND x.rsvp = 'maybe'")} AS maybe,
           ${count("guests", " AND x.rsvp = 'not_going'")} AS not_going,
           ${count("comments")} AS comments,
           ${count("photos")} AS photos,
           ${count("song_adds")} AS songs,
           ${count("checklist_items")} AS items
         FROM events e WHERE ${where} ORDER BY ${order} LIMIT ?2`,
      )
      .bind(today, limit)
      .all<{ title: string; date: string; time: string; created_at: string; last_activity: string; guests: number; going: number; maybe: number; not_going: number; comments: number; photos: number; songs: number; items: number }>();
  const line = (r: Awaited<ReturnType<typeof eventLines>>["results"][number]): AdminEvent => ({
    title: r.title,
    date: r.date,
    time: r.time,
    createdAt: r.created_at,
    lastActivity: r.last_activity,
    guests: r.guests,
    going: r.going,
    maybe: r.maybe,
    notGoing: r.not_going,
    comments: r.comments,
    photos: r.photos,
    songs: r.songs,
    items: r.items,
  });
  const upcoming = await eventLines("e.date >= ?1", "e.date, e.time, e.created_at", ADMIN_UPCOMING_MAX);
  const past = await eventLines("e.date < ?1", "e.date DESC, e.time DESC, e.created_at DESC", ADMIN_PAST_MAX);

  // What was added in the last day, week and 30 days.
  const since = [1, 7, 30].map((days) => sqlTime(nowMs - days * 86_400_000));
  const activity = [];
  for (const [kind, table] of ACTIVITY) {
    const row = has(table)
      ? await db
          .prepare(`SELECT COALESCE(SUM(created_at >= ?1), 0) AS day, COALESCE(SUM(created_at >= ?2), 0) AS week, COUNT(*) AS month FROM ${table} WHERE created_at >= ?3`)
          .bind(since[0], since[1], since[2])
          .first<{ day: number; week: number; month: number }>()
      : null;
    activity.push({ kind, day: row?.day ?? 0, week: row?.week ?? 0, month: row?.month ?? 0 });
  }

  // Background pictures live in the database (migration 0004).
  const backgrounds = has("event_backgrounds")
    ? await db.prepare("SELECT COUNT(*) AS count, COALESCE(SUM(LENGTH(data)), 0) AS bytes FROM event_backgrounds").first<{ count: number; bytes: number }>()
    : null;

  return {
    generatedAt: new Date(nowMs).toISOString(),
    today,
    events: { total: split?.total ?? 0, today: split?.today ?? 0, upcoming: split?.upcoming ?? 0, past: split?.past ?? 0 },
    upcoming: upcoming.results.map(line),
    past: past.results.map(line),
    activity,
    tables,
    databaseBytes: typeof past.meta?.size_after === "number" ? past.meta.size_after : null,
    backgrounds: { count: backgrounds?.count ?? 0, bytes: backgrounds?.bytes ?? 0 },
    files: bucket ? await countFiles(bucket) : null,
    settings,
  };
}

// How many files of each kind the bucket holds and what they weigh. Stops after ADMIN_FILE_PAGES
// pages: `truncated` then says the numbers are a lower bound.
async function countFiles(bucket: R2Bucket) {
  const kinds: Record<FileKind, { count: number; bytes: number }> = {
    photo: { count: 0, bytes: 0 },
    thumb: { count: 0, bytes: 0 },
    commentPicture: { count: 0, bytes: 0 },
    other: { count: 0, bytes: 0 },
  };
  let cursor: string | undefined;
  let pages = 0;
  do {
    const page = await bucket.list({ cursor, limit: 1000 });
    for (const o of page.objects) {
      const kind = kinds[fileKind(o.key)];
      kind.count++;
      kind.bytes += o.size;
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor && ++pages < ADMIN_FILE_PAGES);
  return { kinds, truncated: !!cursor, counted: Object.values(kinds).reduce((n, k) => n + k.count, 0) };
}
