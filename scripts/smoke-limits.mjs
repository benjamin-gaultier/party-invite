// Rate-limit checks against a running server (npm run dev).
// Run it last: it uses up this machine's quota for creating and joining events, so the other
// smoke scripts fail with 429 for the next minute.
const base = process.argv[2] || "http://localhost:8787";
let failed = 0;
const check = (label, cond) => {
  console.log(`${cond ? "ok  " : "FAIL"} ${label}`);
  if (!cond) failed++;
};
async function call(path, { method = "GET", body, token } = {}) {
  const res = await fetch(base + "/api" + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}
// Runs `n` calls in a row and counts the accepted ones. A limit of `max` per minute lets at
// most 2 * max through (when the run straddles two one-minute windows).
async function burst(n, okStatus, fn) {
  const codes = [];
  for (let i = 0; i < n; i++) codes.push((await fn(i)).status);
  return { ok: codes.filter((s) => s === okStatus).length, refused: codes.filter((s) => s === 429).length, n };
}
const limited = (r, max) => r.ok <= 2 * max && r.refused === r.n - r.ok && r.refused > 0;

const made = await call("/parties", { method: "POST", body: { title: "Limits", date: "2030-06-01", hostName: "Host" } });
check("create event -> 201 (if not, wait a minute and run again)", made.status === 201);
const { eventId, guest: host } = made.data;

check("joining: 30 a minute per IP", limited(await burst(70, 201, (i) => call(`/parties/${eventId}/join`, { method: "POST", body: { name: "Bot " + i } })), 30));
check("creating events: 10 a minute per IP", limited(await burst(25, 201, (i) => call("/parties", { method: "POST", body: { title: "Spam " + i, date: "2030-01-01", hostName: "x" } })), 10));

check("things to bring: 30 a minute per guest", limited(await burst(70, 201, (i) => call(`/parties/${eventId}/items`, { method: "POST", body: { text: "Truc " + i }, token: host.token })), 30));

const full = (await call(`/parties/${eventId}`, { token: host.token })).data;
if (full.gifs) {
  check("GIF searches: 20 a minute per guest", limited(await burst(50, 200, () => call(`/parties/${eventId}/gifs?q=danse`, { token: host.token })), 20));
} else console.log("skip GIF search limit (no GIPHY key)");
if (full.pictures) {
  const gif = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (ch) => ch.charCodeAt(0));
  const upload = () => fetch(`${base}/api/parties/${eventId}/comment-images`, { method: "POST", headers: { Authorization: `Bearer ${host.token}`, "Content-Type": "image/gif" }, body: gif });
  check("comment pictures: 20 a minute per guest", limited(await burst(50, 201, upload), 20));
} else console.log("skip picture limit (no bucket)");

console.log(failed ? `\n${failed} check(s) failed` : "\nAll limit checks passed");
process.exit(failed ? 1 : 0);
