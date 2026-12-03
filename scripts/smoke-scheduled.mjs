// End-to-end check of the nightly housekeeping (`scheduled` in src/index.ts) against a local server.
// Usage: node scripts/smoke-scheduled.mjs [baseUrl] [spotifyUrl, unused] [mode]
//   mode "on"    the server runs with --var RETENTION_DAYS:365: old events are deleted, completely
//   mode "off"   no RETENTION_DAYS: no event is touched, the run only counts what a year would delete
//   mode "floor" --var RETENTION_DAYS:29: below the 30-day floor, so refused: same as "off"
// By hand: npx wrangler dev --var RETENTION_DAYS:365, then node scripts/smoke-scheduled.mjs http://localhost:8787 - on
// (on an empty local database: the script counts rows).
// The cron is fired through wrangler dev's /cdn-cgi/handler/scheduled. Rows are seeded and counted
// through wrangler dev's local explorer API (/cdn-cgi/local/explorer/api: SQL on the local D1, the
// local R2 bucket's keys, the captured console logs). Both exist only on a local server.
const base = process.argv[2] || "http://localhost:8787";
const mode = process.argv[4] || "on";
const RETENTION = 365;
const BATCH = 20; // RETENTION_BATCH in src/housekeeping.ts
let failed = 0;
const check = (label, cond) => {
  console.log(`${cond ? "ok  " : "FAIL"} ${label}`);
  if (!cond) failed++;
};

async function call(path, { method = "GET", body, token, form, raw, type } = {}) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  if (body) headers["Content-Type"] = "application/json";
  if (type) headers["Content-Type"] = type;
  const res = await fetch(base + "/api" + path, { method, headers, body: raw || form || (body ? JSON.stringify(body) : undefined) });
  const ct = res.headers.get("Content-Type") || "";
  return { status: res.status, headers: res.headers, data: ct.includes("json") ? await res.json() : new Uint8Array(await res.arrayBuffer()) };
}

// ---------- the local explorer ----------
const explorer = `${base}/cdn-cgi/local/explorer/api`;
async function explore(path, init) {
  const res = await fetch(explorer + path, init);
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) throw new Error(`local explorer ${path}: ${res.status} ${JSON.stringify(data)?.slice(0, 300)} (this script needs wrangler dev's local explorer API)`);
  return data;
}
const dbId = (await explore("/d1/database")).result[0].uuid;
const bucketName = (await explore("/r2/buckets")).result.buckets[0].name;
// Runs one statement; returns its rows as arrays.
async function sql(text) {
  const data = await explore(`/d1/database/${dbId}/raw`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sql: text }) });
  if (!data.result[0]?.success) throw new Error(`SQL failed: ${text}`);
  return data.result[0].results.rows;
}
const count = async (table, where) => (await sql(`SELECT COUNT(*) FROM ${table} WHERE ${where}`))[0][0];
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const files = async (prefix) => (await explore(`/r2/buckets/${encodeURIComponent(bucketName)}/objects?prefix=${encodeURIComponent(prefix)}`)).result.map((o) => o.key);
// The housekeeping reports logged so far, oldest first.
async function reports() {
  const data = await explore("/local/observability/query", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sql: "SELECT message FROM logs WHERE message LIKE '%housekeeping%' ORDER BY ts_ms, seq" }) });
  return data.result.rows.map((r) => r[0]);
}
async function runCron() {
  const before = (await reports()).length;
  const res = await fetch(`${base}/cdn-cgi/handler/scheduled?cron=${encodeURIComponent("17 3 * * *")}`);
  const logs = await reports();
  const line = logs.slice(before).find((m) => m.includes("rateLimitRowsDeleted")) || "";
  // The log line is ["housekeeping", "<json>"].
  let report = null;
  try {
    report = JSON.parse(JSON.parse(line)[1]);
  } catch {
    // checked by the caller
  }
  return { status: res.status, line, report };
}

// ---------- dates ----------
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date()); // as the Worker sees it
const daysAgo = (n) => new Date(Date.parse(`${today}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
const LONG_AGO = "2019-03-01 10:00:00";
const backdate = (eventId) => sql(`UPDATE events SET updated_at = ${q(LONG_AGO)} WHERE id = ${q(eventId)}`);

// ---------- an event with everything in it ----------
const jpeg = (n) => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(n).fill(7)])], { type: "image/jpeg" });
const TABLES = ["guests", "comments", "photos", "checklist_items", "removed_guests", "event_revs", "event_backgrounds", "song_adds", "spotify_links", "spotify_states"];
async function fullEvent(title) {
  const created = await call("/parties", { method: "POST", body: { title, date: "2031-01-01", time: "20:00", address: "1 rue du Test", hostName: "Host" } });
  const { eventId, guest: host } = created.data;
  const guest = (await call(`/parties/${eventId}/join`, { method: "POST", body: { name: "Guest" } })).data.guest;
  const gone = (await call(`/parties/${eventId}/join`, { method: "POST", body: { name: "Removed" } })).data.guest;
  await call(`/parties/${eventId}/rsvp`, { method: "PUT", body: { status: "going" }, token: guest.token });
  // a comment with a picture, a reaction, a list item, an album photo, a background picture
  const picture = (await call(`/parties/${eventId}/comment-images`, { method: "POST", raw: jpeg(900), type: "image/jpeg", token: guest.token })).data.id;
  const comments = (await call(`/parties/${eventId}/comments`, { method: "POST", body: { body: `Hello\n[img:${picture}:800x600]` }, token: guest.token })).data.comments;
  const commentId = comments.at(-1).id;
  await call(`/parties/${eventId}/comments/${commentId}/like`, { method: "PUT", body: { liked: true, emoji: "🎉" }, token: host.token });
  await call(`/parties/${eventId}/items`, { method: "POST", body: { text: "Chips" }, token: guest.token });
  const form = new FormData();
  form.append("photo", jpeg(4000), "p.jpg");
  form.append("thumb", jpeg(400), "t.jpg");
  form.append("width", "1600");
  form.append("height", "1200");
  const photo = (await call(`/parties/${eventId}/photos`, { method: "POST", form, token: guest.token })).data.id;
  await call(`/parties/${eventId}/background`, { method: "PUT", raw: jpeg(2000), type: "image/jpeg", token: host.token });
  // a picture uploaded a moment ago and (not yet) in any comment
  const loose = (await call(`/parties/${eventId}/comment-images`, { method: "POST", raw: jpeg(700), type: "image/jpeg", token: guest.token })).data.id;
  await call(`/parties/${eventId}/guests/${gone.id}`, { method: "DELETE", token: host.token }); // leaves a removed_guests marker
  await call(`/parties/${eventId}`, { token: guest.token }); // makes the event_revs row
  // Spotify rows, straight in the database (the fake Spotify isn't needed for this)
  await sql(`INSERT INTO spotify_links (event_id, guest_id, playlist_id, access_token, refresh_token, expires_at) VALUES (${q(eventId)}, ${q(host.id)}, 'pl', 'enc:x', 'enc:y', 0)`);
  await sql(`INSERT INTO song_adds (id, event_id, guest_id, track_id, title, artists) VALUES (${q("song-" + eventId)}, ${q(eventId)}, ${q(guest.id)}, 'track1234567', 'Song', 'Artist')`);
  const state = `state-${eventId}`;
  await sql(`INSERT INTO spotify_states (state, event_id, guest_id, created_at) VALUES (${q(state)}, ${q(eventId)}, ${q(host.id)}, ${Math.floor(Date.now() / 1000) - 60})`);
  return { eventId, host, guest, picture, loose, photo, commentId, state };
}
async function rowCounts(e) {
  const counts = {};
  for (const table of TABLES) counts[table] = await count(table, `event_id = ${q(e.eventId)}`);
  counts.events = await count("events", `id = ${q(e.eventId)}`);
  counts.comment_likes = await count("comment_likes", `comment_id = ${q(e.commentId)}`);
  return counts;
}
const everyTableHasRows = (c) => Object.values(c).every((n) => n >= 1);
const noRowAnywhere = (c) => Object.values(c).every((n) => n === 0);
async function isIntact(e) {
  const full = await call(`/parties/${e.eventId}`, { token: e.guest.token });
  const served = await Promise.all([`/parties/${e.eventId}/photos/${e.photo}`, `/parties/${e.eventId}/photos/${e.photo}?thumb=1`, `/parties/${e.eventId}/comment-images/${e.picture}`, `/parties/${e.eventId}/comment-images/${e.loose}`, `/parties/${e.eventId}/background`].map((p) => call(p)));
  return full.status === 200 && full.data.comments?.length === 1 && full.data.guests?.length === 2 && full.data.items?.length === 1 && full.data.photos?.photos?.length === 1 && served.every((r) => r.status === 200) && everyTableHasRows(await rowCounts(e)) && (await files(`${e.eventId}/`)).length === 4;
}
async function isGone(e) {
  const open = await call(`/parties/${e.eventId}`, { token: e.guest.token });
  const served = await Promise.all([`/parties/${e.eventId}/photos/${e.photo}`, `/parties/${e.eventId}/comment-images/${e.picture}`, `/parties/${e.eventId}/background`].map((p) => call(p)));
  return { api: open.status === 404 && served.every((r) => r.status === 404), rows: noRowAnywhere(await rowCounts(e)), files: (await files(`${e.eventId}/`)).length === 0 };
}

// ---------- seed ----------
check("the database starts without events (run this on a fresh local server)", (await count("events", "1 = 1")) === 0);

const old = await fullEvent("Old party <b>&</b> friends"); // 2019: due at 365 days
check("old event: created with rows in every table and 4 files", everyTableHasRows(await rowCounts(old)) && (await files(`${old.eventId}/`)).length === 4);
check("old event: host moves its date to 2019", (await call(`/parties/${old.eventId}`, { method: "PATCH", body: { date: "2019-01-01" }, token: old.host.token })).status === 200);
await backdate(old.eventId);

const recent = await fullEvent("Recent party"); // 300 days ago: not due
await call(`/parties/${recent.eventId}`, { method: "PATCH", body: { date: daysAgo(300) }, token: recent.host.token });
await backdate(recent.eventId);

const typo = await fullEvent("Typo party"); // a date in 2019, but edited just now: the grace period protects it
await call(`/parties/${typo.eventId}`, { method: "PATCH", body: { date: "2019-01-02" }, token: typo.host.token });

// Small events straight in the database (10 new events a minute is the limit through the API).
const bare = async (id, date) => {
  await sql(`INSERT INTO events (id, title, date, created_at, updated_at) VALUES (${q(id)}, ${q("Bare " + id)}, ${q(date)}, ${q(LONG_AGO)}, ${q(LONG_AGO)})`);
  await sql(`INSERT INTO guests (id, event_id, name, token_hash, is_host) VALUES (${q("g-" + id)}, ${q(id)}, 'Host', ${q("hash-" + id)}, 1)`);
};
await bare("edge-365", daysAgo(RETENTION)); // exactly 365 days ago: "more than 365 days" is not reached
await bare("edge-366", daysAgo(RETENTION + 1)); // due, and the newest of the due ones
await bare("future", "2031-06-01");
const BROKEN = ["", "2019-13-45", "2019-02-30", "0000-00-00", "2019-1-1", "hier"];
for (const [i, date] of BROKEN.entries()) await bare(`broken-${i}`, date); // no date or not a date: never deleted
for (let i = 0; i < 23; i++) await bare(`bulk-${String(i).padStart(2, "0")}`, "2019-06-15"); // due: more than one run's worth
const DUE = 1 + 23 + 1; // old, bulk-*, edge-366

// Housekeeping rows: expired ones and live ones.
const nowS = Math.floor(Date.now() / 1000);
const ticket = await call(`/parties/${recent.eventId}/calendar`, { method: "POST", token: recent.guest.token }); // a live calendar ticket
await sql(`INSERT INTO rate_limits (key, bucket, count) VALUES ('create:old-window', ${nowS - 8000}, 3), ('giphy:old-window', ${nowS - 90000}, 80), ('join:recent-window', ${nowS - 3600}, 2), ('ics:expired-ticket', ${nowS - 5}, 1), ('ics:long-expired-ticket', ${nowS - 9000}, 0)`);
await sql(`INSERT INTO spotify_states (state, event_id, guest_id, created_at) VALUES ('expired-state', ${q(recent.eventId)}, ${q(recent.host.id)}, ${nowS - 901}), ('very-old-state', ${q(recent.eventId)}, ${q(recent.host.id)}, 1000)`);
const liveRateRows = await count("rate_limits", `bucket >= ${nowS - 7200} AND key NOT LIKE 'ics:expired%'`);

// ---------- the cron runs ----------
const eventsBefore = await count("events", "1 = 1");
const first = await runCron();
check("the scheduled handler runs", first.status === 200 && !!first.report);
const r = first.report || {};

check("old rate-limit windows are gone", (await count("rate_limits", "key IN ('create:old-window', 'giphy:old-window')")) === 0);
check("expired calendar tickets are gone", (await count("rate_limits", "key LIKE 'ics:%expired-ticket'")) === 0);
check("the report counts them (4 rows)", r.rateLimitRowsDeleted === 4);
check("live rate-limit rows stay", (await count("rate_limits", "key = 'join:recent-window'")) === 1 && (await count("rate_limits", "1 = 1")) === liveRateRows);
check("a live calendar ticket still works", ticket.status === 201 && (await fetch(base + ticket.data.url)).status === 200);
check("expired Spotify consent states are gone", (await count("spotify_states", "state IN ('expired-state', 'very-old-state')")) === 0 && r.spotifyStatesDeleted === 2);
check("fresh Spotify consent states stay", (await count("spotify_states", `state = ${q(recent.state)}`)) === 1);
check("a picture uploaded a moment ago, in no comment yet, stays", r.orphanPicturesDeleted === 0 && (await call(`/parties/${recent.eventId}/comment-images/${recent.loose}`)).status === 200);

const logText = first.line;
check("the log line holds counts only: no title, no name, no event id", !!logText && ![old.eventId, recent.eventId, "Old party", "Recent party", "Host", "Guest", "bulk-", "Bare"].some((s) => logText.includes(s)) && Object.values(r).every((v) => typeof v === "number" || ["off", "yes", "invalid", "too small", "too big"].includes(v)));

if (mode === "on") {
  check("config says 365 days", (await call("/config")).data.retentionDays === RETENTION);
  check(`first run deletes ${BATCH} events, no more`, r.retentionDays === RETENTION && r.eventsDeleted === BATCH && r.moreEventsNextRun === "yes" && (await count("events", "1 = 1")) === eventsBefore - BATCH);
  const gone = await isGone(old);
  check("old event: the link and its pictures answer 404", gone.api);
  check(`old event: no row left in any table (${TABLES.join(", ")}, comment_likes)`, gone.rows);
  check("old event: no file left in the bucket (album photo, thumbnail, comment pictures)", gone.files);
  check("oldest first: the newest due event waits for the next run", (await count("events", "id = 'edge-366'")) === 1);

  const second = await runCron();
  check("second run deletes the rest", second.report?.eventsDeleted === DUE - BATCH && second.report?.moreEventsNextRun === undefined && (await count("events", "id = 'edge-366' OR id LIKE 'bulk-%'")) === 0);
  const third = await runCron();
  check("third run finds nothing to delete", third.report?.eventsDeleted === 0 && (await count("events", "1 = 1")) === eventsBefore - DUE);
} else {
  const config = (await call("/config")).data;
  check("config says no automatic deletion", config.retentionDays === 0);
  check("no event is deleted", (await count("events", "1 = 1")) === eventsBefore && r.eventsDeleted === undefined && r.retentionDays === "off");
  check("old event: untouched", await isIntact(old));
  if (mode === "floor") check("a value under the floor is reported as refused", r.retentionRefused === "too small");
  else check(`the report says how many events ${RETENTION} days would delete (${DUE})`, r.previewDays === RETENTION && r.eventsOlderThanPreview === DUE && r.retentionRefused === undefined);
}

// What must survive in every mode.
check("recent event (300 days ago): untouched", await isIntact(recent));
check("event edited a moment ago with a date in 2019: untouched", await isIntact(typo));
check("exactly 365 days ago: kept", (await count("events", "id = 'edge-365'")) === 1);
check("future event: kept", (await count("events", "id = 'future'")) === 1);
check("events with no date or a broken date: kept", (await count("events", "id LIKE 'broken-%'")) === BROKEN.length);
check("their guests are still there", (await count("guests", "event_id LIKE 'broken-%' OR event_id IN ('edge-365', 'future')")) === BROKEN.length + 2);

// The owner's "delete the event" goes through the same code: files and rows.
const del = await call(`/parties/${recent.eventId}`, { method: "DELETE", token: recent.host.token });
const after = await isGone(recent);
check("owner deletes an event: link, rows and files are gone at once", del.status === 200 && after.api && after.rows && after.files);

console.log(failed ? `\n${failed} check(s) failed` : `\nall housekeeping checks passed (mode ${mode})`);
process.exit(failed ? 1 : 0);
