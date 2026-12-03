// End-to-end check of the site owner's dashboard (GET /api/admin/dashboard, src/admin.ts)
// against a local server started with an ADMIN_TOKEN.
// Usage: node scripts/smoke-admin.mjs [baseUrl] [spotifyUrl, unused] [key]
// By hand: npx wrangler dev --var ADMIN_TOKEN:smoke-admin-key-0123456789, then
//   node scripts/smoke-admin.mjs http://localhost:8787
// on an empty local database (the script counts rows), with nothing else calling the dashboard
// (20 keys a minute per IP). The past event is dated through wrangler dev's local explorer API
// (/cdn-cgi/local/explorer/api), which exists only on a local server.
// What it checks: the key, the numbers, and that nothing but titles, dates and counts goes out
// (the privacy page says so: CLAIM see-admin in public/app.js).
const base = process.argv[2] || "http://localhost:8787";
const key = process.argv[4] || "smoke-admin-key-0123456789";
let failed = 0;
const check = (label, cond) => {
  console.log(`${cond ? "ok  " : "FAIL"} ${label}`);
  if (!cond) failed++;
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function call(path, { method = "GET", body, token, form, raw, type } = {}) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  if (body) headers["Content-Type"] = "application/json";
  if (type) headers["Content-Type"] = type;
  const res = await fetch(base + "/api" + path, { method, headers, body: raw || form || (body ? JSON.stringify(body) : undefined) });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    // not JSON
  }
  return { status: res.status, headers: res.headers, data, text };
}
const dashboard = (token) => call("/admin/dashboard", { token });

const explorer = `${base}/cdn-cgi/local/explorer/api`;
async function sql(text) {
  const ask = async (path, init) => {
    const res = await fetch(explorer + path, init);
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) throw new Error(`local explorer ${path}: ${res.status} (this script needs wrangler dev's local explorer API)`);
    return data;
  };
  const dbId = (await ask("/d1/database")).result[0].uuid;
  const data = await ask(`/d1/database/${dbId}/raw`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sql: text }) });
  if (!data.result[0]?.success) throw new Error(`SQL failed: ${text}`);
}

const jpeg = (n) => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(n).fill(7)])], { type: "image/jpeg" });
function photoForm() {
  const f = new FormData();
  f.append("photo", jpeg(5000), "p.jpg");
  f.append("thumb", jpeg(500), "t.jpg");
  f.append("width", "1600");
  f.append("height", "1200");
  return f;
}

// ---------- the key ----------
const noKey = await dashboard();
check("no key -> 401", noKey.status === 401 && typeof noKey.data?.error === "string");
check("a wrong key -> 401", (await dashboard("not-the-right-key-not-the-right-key")).status === 401);
check("the key in the address is not read -> 401", (await call(`/admin/dashboard?key=${encodeURIComponent(key)}`)).status === 401);
check("only GET exists", (await call("/admin/dashboard", { method: "POST", token: key })).status === 404);

const empty = await dashboard(key);
check("the right key -> 200, never cached (if not: is the server started with this ADMIN_TOKEN?)", empty.status === 200 && (empty.headers.get("Cache-Control") || "").includes("no-store"));
if (empty.status !== 200) {
  console.log("\nThe dashboard did not open: the other checks are skipped.");
  process.exit(1);
}
check("an empty site shows zeros (if not: this script needs an empty database)", same(empty.data.events, { total: 0, today: 0, upcoming: 0, past: 0 }) && empty.data.upcoming.length === 0 && empty.data.past.length === 0);
const today = empty.data.today;
check("today is a day", /^\d{4}-\d{2}-\d{2}$/.test(today));

// ---------- three events: one later with a bit of everything, one today, one past ----------
const secrets = []; // what must never show in the dashboard
const keep = (...values) => (secrets.push(...values.map(String)), values[0]);

const later = await call("/parties", {
  method: "POST",
  body: { title: "Admin smoke later", date: "2031-05-01", time: "20:00", address: keep("12 rue du Secret"), description: keep("Détails réservés aux invités"), theme: keep("Thème confidentiel"), hostName: keep("Zoéhôte") },
});
check("create events -> 201", later.status === 201);
const { eventId, guest: host } = later.data;
keep(eventId, host.id, host.token);
const at = `/parties/${eventId}`;
const guests = [];
for (const [name, status] of [["Alphaguest", "going"], ["Betaguest", "maybe"], ["Gammaguest", "not_going"]]) {
  const joined = (await call(`${at}/join`, { method: "POST", body: { name: keep(name) } })).data.guest;
  keep(joined.id, joined.token);
  await call(`${at}/rsvp`, { method: "PUT", body: { status }, token: joined.token });
  guests.push(joined);
}
const said = await call(`${at}/comments`, { method: "POST", body: { body: keep("Commentaire que le tableau de bord ne montre pas") }, token: guests[0].token });
await call(`${at}/comments`, { method: "POST", body: { body: keep("Deuxième message privé") }, token: host.token });
const firstComment = said.data.comments.find((c) => c.body.includes("Commentaire que"));
await call(`${at}/comments/${keep(firstComment.id)}/like`, { method: "PUT", body: { liked: true }, token: host.token });
await call(`${at}/items`, { method: "POST", body: { text: keep("Fromage confidentiel") }, token: host.token });
await call(`${at}/items`, { method: "POST", body: { text: keep("Tire-bouchon caché") }, token: guests[1].token });
await call(`${at}/background`, { method: "PUT", raw: jpeg(2000), type: "image/jpeg", token: host.token });
const photo = await call(`${at}/photos`, { method: "POST", form: photoForm(), token: guests[0].token });
const picture = await call(`${at}/comment-images`, { method: "POST", raw: jpeg(800), type: "image/jpeg", token: guests[0].token });
const filesOn = photo.status === 201 && picture.status === 201;
if (filesOn) {
  keep(photo.data.id, picture.data.id);
  await call(`${at}/comments`, { method: "POST", body: { body: `[img:${picture.data.id}:10x10]` }, token: guests[0].token });
} else console.log(`skip the file counts (no bucket: photo -> ${photo.status}, picture -> ${picture.status})`);

const now = await call("/parties", { method: "POST", body: { title: "Admin smoke today", date: today, hostName: keep("Aujourdhôte") } });
const old = await call("/parties", { method: "POST", body: { title: "Admin smoke past", date: "2031-06-01", hostName: keep("Passéhôte") } });
keep(now.data.eventId, now.data.guest.id, now.data.guest.token, old.data.eventId, old.data.guest.id, old.data.guest.token);
await sql(`UPDATE events SET date = '2020-02-02' WHERE id = '${old.data.eventId}'`);

// ---------- the numbers ----------
const seen = await dashboard(key);
const d = seen.data;
check("events: one today, one later, one past", same(d.events, { total: 3, today: 1, upcoming: 1, past: 1 }));
check("today and later are listed soonest first, past apart", same(d.upcoming.map((e) => e.title), ["Admin smoke today", "Admin smoke later"]) && same(d.past.map((e) => e.title), ["Admin smoke past"]));
const line = d.upcoming.find((e) => e.title === "Admin smoke later") || {};
const comments = filesOn ? 3 : 2;
check("an event's line: date, time and counts", line.date === "2031-05-01" && line.time === "20:00" && line.guests === 4 && line.going === 1 && line.maybe === 1 && line.notGoing === 1 && line.comments === comments && line.photos === (filesOn ? 1 : 0) && line.songs === 0 && line.items === 2);
check("…and when it was created and last used", /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(line.createdAt) && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(line.lastActivity) && line.lastActivity >= line.createdAt);
check("the past event's line", d.past[0]?.date === "2020-02-02" && d.past[0]?.guests === 1 && d.past[0]?.comments === 0);
const LINE_KEYS = ["title", "date", "time", "createdAt", "lastActivity", "guests", "going", "maybe", "notGoing", "comments", "photos", "songs", "items"];
check("a line holds nothing else", [...d.upcoming, ...d.past].every((e) => same(Object.keys(e), LINE_KEYS)));

const rows = Object.fromEntries(d.tables.map((t) => [t.name, t.rows]));
check("rows per table", rows.events === 3 && rows.guests === 6 && rows.comments === comments && rows.comment_likes === 1 && rows.checklist_items === 2 && rows.photos === (filesOn ? 1 : 0) && rows.event_backgrounds === 1);
check("every table of the site is counted, the database's own ones are not", ["song_adds", "rate_limits", "removed_guests"].every((t) => typeof rows[t] === "number") && !d.tables.some((t) => /^(sqlite_|_cf_|d1_)/.test(t.name)));
const added = Object.fromEntries(d.activity.map((a) => [a.kind, a]));
check("what was added lately", same(added.events, { kind: "events", day: 3, week: 3, month: 3 }) && added.guests.day === 6 && added.comments.month === comments && added.reactions.week === 1 && added.items.day === 2 && added.songs.month === 0);
check("background pictures are weighed", d.backgrounds.count === 1 && d.backgrounds.bytes === 2004);
if (filesOn) {
  check(
    "files per kind, with their weight",
    same(d.files, { kinds: { photo: { count: 1, bytes: 5004 }, thumb: { count: 1, bytes: 504 }, commentPicture: { count: 1, bytes: 804 }, other: { count: 0, bytes: 0 } }, truncated: false, counted: 3 }),
  );
}
check("database size is a number or unknown", d.databaseBytes === null || (Number.isInteger(d.databaseBytes) && d.databaseBytes > 0));
check("settings are yes/no and numbers", same(Object.keys(d.settings), ["retentionDays", "retentionGraceDays", "spotify", "gifs", "photos", "contact"]) && Number.isInteger(d.settings.retentionDays) && d.settings.retentionGraceDays === 30 && ["spotify", "gifs", "photos", "contact"].every((k) => typeof d.settings[k] === "boolean"));
check("the report's own keys", same(Object.keys(d), ["generatedAt", "today", "events", "upcoming", "past", "activity", "tables", "databaseBytes", "backgrounds", "files", "settings"]));

// ---------- what never goes out ----------
const leaked = secrets.filter((s) => s && seen.text.includes(s));
check(`no event link, name, address, detail, comment, list item, token or file id (${secrets.length} looked for)`, secrets.length > 25 && leaked.length === 0);
if (leaked.length) console.log("     found:", leaked.map((s) => s.slice(0, 12) + "…").join(", "));
check("a guest's key does not open it", (await dashboard(host.token)).status === 401);

// ---------- 20 keys a minute per IP, right or wrong ----------
// Last: after this the dashboard answers 429 for the rest of the minute.
async function burst() {
  const codes = [];
  for (let i = 0; i < 30; i++) codes.push((await dashboard(`wrong-key-number-${i}-0123456789`)).status);
  return codes;
}
let codes = await burst();
let after = await dashboard(key);
if (after.status === 200) {
  // The minute turned between the burst and this call: once more.
  codes = await burst();
  after = await dashboard(key);
}
const refused = codes.filter((s) => s === 429).length;
check("guessing keys: 20 a minute per IP", refused > 0 && codes.every((s) => s === 401 || s === 429) && codes.indexOf(429) <= 20);
check("…and then the right key waits too", after.status === 429);
check("no key at all still says 401 (it is not counted)", (await dashboard()).status === 401);

console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
