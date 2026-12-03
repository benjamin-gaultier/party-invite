// The pure rules of the nightly housekeeping (see `housekeeping` in src/index.ts): which setting
// turns automatic deletion on, which events are due, which comment pictures are orphans.
// No database and no clock in here, so scripts/test-housekeeping.mjs can check them with dates.

// ---------- event retention (automatic deletion of old events) ----------
// OFF unless the `RETENTION_DAYS` variable holds a whole number of days, at least RETENTION_MIN_DAYS.

export const RETENTION_MIN_DAYS = 30; // safety floor: a smaller value is refused (deletion stays off)
export const RETENTION_MAX_DAYS = 36500;
export const RETENTION_PREVIEW_DAYS = 365; // while it is off, the nightly run counts what this would delete
export const RETENTION_BATCH = 20; // events deleted per run at most
// An event whose settings the host touched (or that was created) less than this many days ago is
// never deleted, whatever its date: a typo in the year must not cost an event the next night.
export const RETENTION_GRACE_DAYS = 30;

export type RetentionSetting = { days: number; refused: "" | "invalid" | "too small" | "too big" };

// The setting as the Worker reads it. `days` 0 = automatic deletion is off.
export function retentionSetting(raw: unknown): RetentionSetting {
  const text = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
  if (text === "" || /^0+$/.test(text)) return { days: 0, refused: "" };
  if (!/^\d{1,9}$/.test(text)) return { days: 0, refused: "invalid" };
  const days = Number(text);
  if (days < RETENTION_MIN_DAYS) return { days: 0, refused: "too small" };
  if (days > RETENTION_MAX_DAYS) return { days: 0, refused: "too big" };
  return { days, refused: "" };
}

const DAY_MS = 86_400_000;

// Day number (days since 1970) of a real calendar date written YYYY-MM-DD, or null: "2030-02-31",
// "2030-13-01", "0000-00-00", "2030-6-1", "" and anything else that isn't a date give null.
export function dayNumber(date: unknown): number | null {
  const m = typeof date === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(date) : null;
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1970) return null;
  const ms = Date.UTC(y, mo - 1, d);
  const back = new Date(ms);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
  return ms / DAY_MS;
}

// YYYY-MM-DD of the day `days` before `today` (itself YYYY-MM-DD), or null when `today` isn't a date.
export function daysBefore(today: string, days: number): string | null {
  const n = dayNumber(today);
  return n === null ? null : new Date((n - days) * DAY_MS).toISOString().slice(0, 10);
}

// D1 stores UTC as "YYYY-MM-DD HH:MM:SS". Milliseconds, or null when it can't be read.
function sqlTimeMs(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) return null;
  const ms = Date.parse(value.replace(" ", "T") + "Z");
  return Number.isFinite(ms) ? ms : null;
}

// Is this event due for automatic deletion? Only when ALL of this holds:
// - `days` is a setting retentionSetting accepts (so never below the floor);
// - the event's date is a real date, more than `days` days before `today` (the day in Paris);
// - its row was last changed (created, or edited by a host) over RETENTION_GRACE_DAYS days ago.
// Anything unreadable (no date, a broken date, a broken timestamp) means "keep".
export function eventIsDue(event: { date: unknown; updated_at: unknown }, days: number, today: string, nowMs: number): boolean {
  if (retentionSetting(days).days !== days || days === 0) return false;
  const eventDay = dayNumber(event.date);
  const todayDay = dayNumber(today);
  if (eventDay === null || todayDay === null) return false;
  if (todayDay - eventDay <= days) return false;
  const changed = sqlTimeMs(event.updated_at);
  if (changed === null) return false;
  return nowMs - changed > RETENTION_GRACE_DAYS * DAY_MS;
}

// ---------- pictures in comments ----------
// A comment names its pictures with "[img:ID:WxH]" lines; the files are <event>/c/<ID> in R2.

export function commentImageIds(body: string): string[] {
  return [...body.matchAll(/^\[img:([A-Za-z0-9_-]{8,40}):\d+x\d+\]$/gm)].map((m) => m[1]);
}

// Keys of the comment pictures nobody will ever see: uploaded more than `graceMs` ago and named
// by none of the event's comments (`bodies`: the text of every comment of that event).
export function orphanCommentImages(objects: { key: string; uploaded: number }[], bodies: string[], nowMs: number, graceMs: number): string[] {
  const used = new Set(bodies.flatMap(commentImageIds));
  return objects.filter((o) => o.uploaded < nowMs - graceMs && !used.has(o.key.slice(o.key.lastIndexOf("/") + 1))).map((o) => o.key);
}
