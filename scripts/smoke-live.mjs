// Checks of the cheap live poll (the event revision) against a running server.
// Usage: npm run dev (in another terminal), then: npm run smoke:live [baseUrl]
// `npm test` runs it on a server whose database has NO event_revs table (as in production
// before migration 0015), so it also checks that the Worker creates the table itself.
// One event and seven joins: well within the rate limits.
const base = process.argv[2] || "http://localhost:8787";
let failed = 0;
const check = (label, cond) => {
  console.log(`${cond ? "ok  " : "FAIL"} ${label}`);
  if (!cond) failed++;
};

async function call(path, { method = "GET", body, token, raw, type } = {}) {
  const res = await fetch(base + "/api" + path, {
    method,
    headers: { "Content-Type": type || "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {}
  return { status: res.status, data, bytes: Buffer.byteLength(text), rev: res.headers.get("X-Event-Rev"), cache: res.headers.get("Cache-Control") };
}

const created = await call("/parties", { method: "POST", body: { title: "Live", date: "2030-06-01", time: "20:00", hostName: "Host" } });
const { eventId, guest: host } = created.data;
const at = `/parties/${eventId}`;
check("creating an event sends no revision", created.status === 201 && created.rev === null);
const join = async (name) => (await call(`${at}/join`, { method: "POST", body: { name } })).data.guest;
const poll = (rev, token = host.token) => call(`${at}${rev === undefined ? "" : `?rev=${encodeURIComponent(rev)}`}`, { token });
const num = (rev) => Number(String(rev).split(".")[0]);
const rest = (rev) => String(rev).slice(String(rev).indexOf("."));
const follows = (before, after) => !!before && !!after && num(after) === num(before) + 1 && rest(after) === rest(before);

// ----- the first full fetch gives a revision (and creates the table when it isn't there) -----
const first = await poll();
let rev = first.data.rev;
check("the full event carries a revision", first.status === 200 && typeof rev === "string" && /^\d+\.\d{8}\.[01]{3}$/.test(rev) && !!first.data.me);
check("the full event is not cacheable", first.cache === "private, no-store");
const same = await poll(rev);
check("poll with the current revision -> {unchanged: true}", same.status === 200 && same.data?.unchanged === true && Object.keys(same.data).length === 1);
check(`the unchanged answer is tiny (${same.bytes} bytes, the full one ${first.bytes})`, same.bytes <= 40 && first.bytes > 300);
check("the unchanged answer is not cacheable", same.cache === "private, no-store");
check("fetching again without a revision gives the same revision", (await poll()).data.rev === rev);

// ----- anything but the current revision -> the whole event -----
for (const bad of ["abc", "0", "1.2.3", `${num(rev) + 1}${rest(rev)}`, `${num(rev)}.19990101${rest(rev).slice(9)}`, `${rev}x`, "9".repeat(500), "%00", "' OR 1=1 --"]) {
  const res = await poll(bad);
  check(`revision ${JSON.stringify(bad.slice(0, 24))} -> full event`, res.status === 200 && res.data?.me?.id === host.id && res.data.rev === rev && !res.data.unchanged);
}
check("empty revision -> full event", (await poll("")).data?.rev === rev);

// ----- who asks comes first -----
{
  const anonymous = await call(`${at}?rev=${encodeURIComponent(rev)}`);
  check("no token + current revision -> the join preview, as without", anonymous.status === 200 && !!anonymous.data.preview && !anonymous.data.unchanged && anonymous.data.rev === undefined);
  const wrong = await poll(rev, "not-a-real-token-0123456789abcdef");
  check("unknown token + current revision -> the join preview", wrong.status === 200 && !!wrong.data.preview && wrong.data.preview.removed === false && !wrong.data.unchanged);
  const other = await call("/parties/nope-nope-nope-nope?rev=" + encodeURIComponent(rev), { token: host.token });
  check("unknown event + a revision -> 404", other.status === 404);
  check("comments still need a token (401)", (await call(`${at}/comments?rev=${encodeURIComponent(rev)}`)).status === 401);
}

// ----- every write moves the revision on, for everyone -----
const ana = await join("Ana");
check("someone joining moves the revision on", (await poll(rev)).data?.guests?.length === 2);
rev = (await poll()).data.rev;
check("a guest gets the same revision as the host", (await poll(undefined, ana.token)).data.rev === rev && (await poll(rev, ana.token)).data?.unchanged === true);

// Runs one write and checks: before it both sides are "unchanged"; the write answers with the
// next revision; the old revision then gets the whole event (with `seen` true in it) and the
// new one "unchanged".
async function bumps(label, write, seen = () => true, watcher = ana.token) {
  const before = (await poll()).data.rev;
  const idle = (await poll(before, watcher)).data?.unchanged === true && (await poll(before)).data?.unchanged === true;
  const res = await write();
  const after = await poll(before, watcher);
  const ok = idle && res.status < 400 && follows(before, res.rev) && after.status === 200 && !after.data.unchanged && after.data.rev === res.rev && !!seen(after.data) && (await poll(res.rev, watcher)).data?.unchanged === true;
  check(`${label} -> next poll gets the whole event with the new revision`, ok);
  if (!ok) console.log("     ", { idle, status: res.status, before, header: res.rev, got: after.data?.rev, unchanged: after.data?.unchanged });
  return res;
}
const put = (path, body, token = host.token) => () => call(`${at}${path}`, { method: "PUT", body, token });

await bumps("rsvp", put("/rsvp", { status: "going" }, ana.token), (d) => d.guests.find((g) => g.id === ana.id).rsvp === "going", host.token);
await bumps("plus-ones", put("/plus-ones", { names: ["Léa"] }, ana.token), (d) => d.guests.find((g) => g.id === ana.id).plusOnes.length === 1, host.token);
await bumps("plus-ones setting", put("/plus-ones-settings", { max: 3 }), (d) => d.plusOnes.max === 3);
await bumps("closing the event to new guests", put("/join-settings", { locked: true }), (d) => d.joining.locked === true);
await bumps("reopening it", put("/join-settings", { locked: false }), (d) => d.joining.locked === false);
await bumps("rename", () => call(`${at}/me`, { method: "PATCH", body: { name: "Anaïs" }, token: ana.token }), (d) => d.guests.some((g) => g.name === "Anaïs"), host.token);
await bumps("event edit", () => call(at, { method: "PATCH", body: { title: "Live !" }, token: host.token }), (d) => d.event.title === "Live !");
await bumps("colors", put("/color", { color: "nuit" }), (d) => d.event.color === "nuit");
await bumps("background picture", () => call(`${at}/background`, { method: "PUT", raw: new Uint8Array([137, 80, 78, 71, 1, 2, 3]), type: "image/png", token: host.token }), (d) => d.event.background_version === 1);
await bumps("background removed", () => call(`${at}/background`, { method: "DELETE", token: host.token }), (d) => d.event.background_version === 0);
await bumps("album setting", put("/photos-settings", { partyDayOnly: true }));
await bumps("co-host given", put(`/guests/${ana.id}/host`, { isHost: true }), (d) => d.me.isHost === true);
await bumps("co-host taken back", put(`/guests/${ana.id}/host`, { isHost: false }), (d) => d.me.isHost === false);

const posted = await bumps("comment", () => call(`${at}/comments`, { method: "POST", body: { body: "Salut" }, token: ana.token }), (d) => d.comments.length === 1, host.token);
const commentId = posted.data.comments[0].id;
await bumps("reaction", put(`/comments/${commentId}/like`, { liked: true, emoji: "🎉" }), (d) => d.comments[0].likes.length === 1);
await bumps("pin", put(`/comments/${commentId}/pin`, { pinned: true }), (d) => d.comments[0].pinned === true);
await bumps("comment edit", () => call(`${at}/comments/${commentId}`, { method: "PATCH", body: { body: "Salut !" }, token: ana.token }), (d) => d.comments[0].body === "Salut !", host.token);
await bumps("comment delete", () => call(`${at}/comments/${commentId}`, { method: "DELETE", token: host.token }), (d) => d.comments.length === 0);

const added = await bumps("item added", () => call(`${at}/items`, { method: "POST", body: { text: "Chips" }, token: ana.token }), (d) => d.items.length === 1, host.token);
const itemId = added.data.items[0].id;
await bumps("item claimed", put(`/items/${itemId}/claim`, { claimed: true }), (d) => d.items[0].claimedBy?.id === host.id);
await bumps("item released", put(`/items/${itemId}/claim`, { claimed: false }), (d) => d.items[0].claimedBy === null);
await bumps("item deleted", () => call(`${at}/items/${itemId}`, { method: "DELETE", token: host.token }), (d) => d.items.length === 0);

// ----- what must NOT move it: reads, refused writes, tickets -----
{
  rev = (await poll()).data.rev;
  const quiet = async (label, run, status) => {
    const res = await run();
    check(`${label} leaves the revision alone`, (status === undefined || res.status === status) && res.rev === null && (await poll(rev)).data?.unchanged === true);
  };
  await quiet("reading the comments", () => call(`${at}/comments`, { token: ana.token }), 200);
  await quiet("a refused write (400)", put("/rsvp", { status: "yes" }, ana.token), 400);
  await quiet("a write without a token (401)", () => call(`${at}/rsvp`, { method: "PUT", body: { status: "going" } }), 401);
  await quiet("a guest trying a host setting (403)", put("/join-settings", { locked: true }, ana.token), 403);
  await quiet("a missing item (404)", put("/items/nope/claim", { claimed: true }, ana.token), 404);
  const ticket = await call(`${at}/calendar`, { method: "POST", token: ana.token });
  await quiet("a calendar ticket", async () => ticket, 201);
  await quiet("the calendar file", () => call(ticket.data.url.replace(/^\/api/, "")), 200);
  await quiet("the join preview", () => call(at), 200);
  await quiet("my events", () => call("/mine", { method: "POST", body: { tokens: [ana.token] } }), 200);
}

// ----- merged and removed guests -----
{
  const dup = await join("Ana bis");
  rev = (await poll()).data.rev;
  check("the duplicate polls cheaply while a guest", (await poll(rev, dup.token)).data?.unchanged === true);
  const merged = await bumps("merging a duplicate", () => call(`${at}/guests/${dup.id}?into=${ana.id}`, { method: "DELETE", token: host.token }), (d) => !d.guests.some((g) => g.id === dup.id));
  const asAlias = await poll(rev, dup.token);
  check("the merged duplicate's token, old revision -> the whole event as the original", asAlias.data?.me?.id === ana.id && asAlias.data.rev === merged.rev);
  check("then it polls cheaply too (alias)", (await poll(asAlias.data.rev, dup.token)).data?.unchanged === true);

  const leo = await join("Léo");
  rev = (await poll()).data.rev;
  check("a guest about to be removed polls cheaply", (await poll(rev, leo.token)).data?.unchanged === true);
  const removed = await bumps("removing a guest", () => call(`${at}/guests/${leo.id}`, { method: "DELETE", token: host.token }), (d) => !d.guests.some((g) => g.id === leo.id));
  const kickedOld = await poll(rev, leo.token);
  const kickedNew = await poll(removed.rev, leo.token);
  check("removed guest + old revision -> preview saying removed", kickedOld.status === 200 && kickedOld.data.preview?.removed === true && !kickedOld.data.unchanged);
  check("removed guest + CURRENT revision -> preview saying removed, never unchanged", kickedNew.status === 200 && kickedNew.data.preview?.removed === true && !kickedNew.data.unchanged && kickedNew.data.rev === undefined);
  check("removed guest can't write (401)", (await call(`${at}/rsvp`, { method: "PUT", body: { status: "going" }, token: leo.token })).status === 401);
  // Removing a merged guest also turns their old duplicate's token away.
  const zoe = await join("Zoé");
  const zoe2 = await join("Zoé bis");
  await call(`${at}/guests/${zoe2.id}?into=${zoe.id}`, { method: "DELETE", token: host.token });
  rev = (await poll()).data.rev;
  check("alias polls cheaply before the removal", (await poll(rev, zoe2.token)).data?.unchanged === true);
  const out = await call(`${at}/guests/${zoe.id}`, { method: "DELETE", token: host.token });
  check("removed guest's alias + current revision -> preview saying removed", (await poll(out.rev, zoe2.token)).data?.preview?.removed === true);
}

// ----- two writes at once: the revision counts both -----
{
  const before = (await poll()).data.rev;
  const both = await Promise.all([put("/rsvp", { status: "maybe" }, ana.token)(), put("/rsvp", { status: "going" })()]);
  const after = (await poll(before)).data;
  check("two writes at once move the revision on twice", both.every((r) => r.status === 200) && num(after.rev) === num(before) + 2 && both.some((r) => r.rev === after.rev));
}

// ----- another event has its own revision -----
{
  const other = await call("/parties", { method: "POST", body: { title: "Ailleurs", date: "2030-06-02", hostName: "Bob" } });
  const otherAt = `/parties/${other.data.eventId}`;
  const otherRev = (await call(otherAt, { token: other.data.guest.token })).data.rev;
  rev = (await poll()).data.rev;
  check("each event has its own revision", typeof otherRev === "string" && num(otherRev) !== num(rev));
  check("this event's revision doesn't pass for the other's", !(await call(`${otherAt}?rev=${encodeURIComponent(rev)}`, { token: other.data.guest.token })).data.unchanged);
  check("a guest of this event + the other event's id -> preview", !!(await call(`${otherAt}?rev=${encodeURIComponent(otherRev)}`, { token: ana.token })).data.preview);
  await call(`${otherAt}/items`, { method: "POST", body: { text: "Pain" }, token: other.data.guest.token });
  check("a write in the other event leaves this one alone", (await poll(rev)).data?.unchanged === true);
}

// ----- deleted event -----
{
  rev = (await poll()).data.rev;
  const gone = await call(at, { method: "DELETE", token: host.token });
  check("deleting the event", gone.status === 200 && gone.rev === null);
  check("deleted event + last revision -> 404 for a guest", (await poll(rev, ana.token)).status === 404 && (await poll(rev)).status === 404);
}

console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
