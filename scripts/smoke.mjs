// End-to-end check of the API against a running server.
// Usage: npm run dev (in another terminal), then: npm run smoke [baseUrl]
const base = process.argv[2] || "http://localhost:8787";
let failed = 0;

function check(label, cond) {
  console.log(`${cond ? "ok  " : "FAIL"} ${label}`);
  if (!cond) failed++;
}

async function call(path, { method = "GET", body, token } = {}) {
  const res = await fetch(base + "/api" + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}

const created = await call("/parties", {
  method: "POST",
  body: { title: "Smoke party", date: "2030-06-01", time: "20:00", address: "1 Main St", hostName: "Host" },
});
check("create event -> 201", created.status === 201);
const { eventId, guest: host } = created.data;
check("event id is long and unguessable", eventId.length >= 20);

const preview = await call(`/parties/${eventId}`);
check("anonymous GET returns preview only", preview.data.preview?.hostName === "Host" && !preview.data.guests);

const joined = await call(`/parties/${eventId}/join`, { method: "POST", body: { name: "Guest" } });
check("join -> 201 with token", joined.status === 201 && joined.data.guest.token);
const guest = joined.data.guest;

const full = await call(`/parties/${eventId}`, { token: guest.token });
check("returning guest sees full event", full.data.me?.name === "Guest" && full.data.guests.length === 2);

const rsvp = await call(`/parties/${eventId}/rsvp`, { method: "PUT", body: { status: "going" }, token: guest.token });
check("rsvp going", rsvp.data.me?.rsvp === "going");
check("bad rsvp rejected", (await call(`/parties/${eventId}/rsvp`, { method: "PUT", body: { status: "yes" }, token: guest.token })).status === 400);
check("rsvp without token rejected", (await call(`/parties/${eventId}/rsvp`, { method: "PUT", body: { status: "going" } })).status === 401);

// Plus-ones
{
  const plus = (names, token = guest.token) => call(`/parties/${eventId}/plus-ones`, { method: "PUT", body: { names }, token });
  const two = await plus(["Léa", ""]);
  check("guest brings two companions", two.status === 200 && two.data.me.plusOnes.join("|") === "Léa|" && two.data.plusOnes?.enabled === true);
  check("companions show in the guest list", two.data.guests.find((g) => g.id === guest.id)?.plusOnes.length === 2);
  check("preview counts companions", (await call(`/parties/${eventId}`)).data.preview.going === 3);
  check("my events counts companions", (await call("/mine", { method: "POST", body: { tokens: [guest.token] } })).data.events[0].going === 3);
  check("plus-ones need a list", (await plus("Léa")).status === 400);
  check("plus-ones need a token", (await call(`/parties/${eventId}/plus-ones`, { method: "PUT", body: { names: [] } })).status === 401);
  check("guest cannot change the limit", (await call(`/parties/${eventId}/plus-ones-settings`, { method: "PUT", body: { max: 0 }, token: guest.token })).status === 403);
  check("bad limit rejected", (await call(`/parties/${eventId}/plus-ones-settings`, { method: "PUT", body: { max: 11 }, token: host.token })).status === 400);
  const one = await call(`/parties/${eventId}/plus-ones-settings`, { method: "PUT", body: { max: 1 }, token: host.token });
  check("host limits to +1", one.status === 200 && one.data.plusOnes.max === 1);
  check("guest keeps companions above a new limit", one.data.guests.find((g) => g.id === guest.id)?.plusOnes.length === 2);
  check("over the limit rejected", (await plus(["A", "B"])).status === 400);
  check("within the limit ok", (await plus(["Tom"])).data.me.plusOnes.join() === "Tom");
  await call(`/parties/${eventId}/rsvp`, { method: "PUT", body: { status: "going" }, token: host.token });
  check("host is not limited", (await plus(["A", "B", "C"], host.token)).status === 200);
  await plus([], host.token);
  const no = await call(`/parties/${eventId}/rsvp`, { method: "PUT", body: { status: "not_going" }, token: guest.token });
  check("not going drops companions", no.data.me.plusOnes.length === 0);
  check("not going can't bring anyone", (await plus(["Tom"])).status === 400);
  await call(`/parties/${eventId}/rsvp`, { method: "PUT", body: { status: "going" }, token: guest.token });
  await call(`/parties/${eventId}/plus-ones-settings`, { method: "PUT", body: { max: 10 }, token: host.token });
}

// Closing the event to new guests
{
  const lock = (locked, token) => call(`/parties/${eventId}/join-settings`, { method: "PUT", body: { locked }, token });
  check("event is open to new guests by default", (await call(`/parties/${eventId}`)).data.preview?.locked === false && full.data.joining?.locked === false);
  check("guest cannot close the event", (await lock(true, guest.token)).status === 403);
  check("closing needs a token", (await lock(true)).status === 401);
  check("bad join setting rejected", (await lock("yes", host.token)).status === 400);
  const closed = await lock(true, host.token);
  check("host closes the event to new guests", closed.status === 200 && closed.data.joining?.locked === true && closed.data.guests.length === 2);
  check("preview says locked", (await call(`/parties/${eventId}`)).data.preview?.locked === true);
  const refused = await call(`/parties/${eventId}/join`, { method: "POST", body: { name: "Late" } });
  check("joining a closed event rejected", refused.status === 403 && /ferm/.test(refused.data?.error || ""));
  const still = await call(`/parties/${eventId}`, { token: guest.token });
  check("guest already in still opens the event", still.data.me?.name === "Guest" && still.data.joining?.locked === true);
  await call(`/parties/${eventId}/guests/${guest.id}/host`, { method: "PUT", body: { isHost: true }, token: host.token });
  const reopened = await lock(false, guest.token);
  check("co-host reopens the event", reopened.status === 200 && reopened.data.joining?.locked === false);
  await call(`/parties/${eventId}/guests/${guest.id}/host`, { method: "PUT", body: { isHost: false }, token: host.token });
  check("preview is open again", (await call(`/parties/${eventId}`)).data.preview?.locked === false);
  const late = await call(`/parties/${eventId}/join`, { method: "POST", body: { name: "Late" } });
  check("joining works again", late.status === 201 && !!late.data.guest?.token);
  await call(`/parties/${eventId}/guests/${late.data.guest.id}`, { method: "DELETE", token: host.token }); // leave the guest list as it was
}

check("guest cannot edit event", (await call(`/parties/${eventId}`, { method: "PATCH", body: { title: "x" }, token: guest.token })).status === 403);
const edited = await call(`/parties/${eventId}`, { method: "PATCH", body: { title: "Renamed" }, token: host.token });
check("host can edit event", edited.data.event?.title === "Renamed");

const themed = await call(`/parties/${eventId}`, {
  method: "PATCH",
  body: { theme: "Paris metro stops", playlist_url: "https://open.spotify.com/playlist/abc123", playlist_note: "Add French songs" },
  token: host.token,
});
check("host sets theme and playlist", themed.data.event?.theme === "Paris metro stops" && themed.data.event?.playlist_url.includes("spotify"));
check("bad playlist link rejected", (await call(`/parties/${eventId}`, { method: "PATCH", body: { playlist_url: "javascript:alert(1)" }, token: host.token })).status === 400);
check("preview shows theme", (await call(`/parties/${eventId}`)).data.preview?.theme === "Paris metro stops");

const posted = await call(`/parties/${eventId}/comments`, { method: "POST", body: { body: "Bonjour !" }, token: guest.token });
check("guest posts a comment", posted.status === 201 && posted.data.comments.at(-1)?.name === "Guest");
await call(`/parties/${eventId}/comments`, { method: "POST", body: { body: "Salut" }, token: host.token });
const listed = await call(`/parties/${eventId}/comments`, { token: guest.token });
check("comments listed oldest first", listed.data.comments.map((c) => c.body).join() === "Bonjour !,Salut");
check("full event includes comments", (await call(`/parties/${eventId}`, { token: guest.token })).data.comments?.length === 2);
check("comments need a token", (await call(`/parties/${eventId}/comments`)).status === 401);
check("empty comment rejected", (await call(`/parties/${eventId}/comments`, { method: "POST", body: { body: " " }, token: guest.token })).status === 400);
const hostComment = listed.data.comments[1];
check("guest cannot delete host's comment", (await call(`/parties/${eventId}/comments/${hostComment.id}`, { method: "DELETE", token: guest.token })).status === 403);
const del = await call(`/parties/${eventId}/comments/${listed.data.comments[0].id}`, { method: "DELETE", token: host.token });
check("host can delete any comment", del.status === 200 && del.data.comments.length === 1);

// Likes
const target = (await call(`/parties/${eventId}/comments`, { token: guest.token })).data.comments.at(-1);
const liked = await call(`/parties/${eventId}/comments/${target.id}/like`, { method: "PUT", body: { liked: true }, token: guest.token });
const likedC = liked.data.comments.find((c) => c.id === target.id);
check("guest likes a comment", liked.status === 200 && likedC.likes.length === 1 && likedC.likes[0].name === "Guest" && likedC.likes[0].at);
await call(`/parties/${eventId}/comments/${target.id}/like`, { method: "PUT", body: { liked: true }, token: guest.token });
check("liking twice counts once", (await call(`/parties/${eventId}/comments`, { token: host.token })).data.comments.find((c) => c.id === target.id).likes.length === 1);
const unliked = await call(`/parties/${eventId}/comments/${target.id}/like`, { method: "PUT", body: { liked: false }, token: guest.token });
check("guest unlikes", unliked.data.comments.find((c) => c.id === target.id).likes.length === 0);
const reacted = await call(`/parties/${eventId}/comments/${target.id}/like`, { method: "PUT", body: { liked: true, emoji: "😂" }, token: guest.token });
check("guest reacts with an emoji", reacted.data.comments.find((c) => c.id === target.id).likes[0]?.emoji === "😂");
const switched = await call(`/parties/${eventId}/comments/${target.id}/like`, { method: "PUT", body: { liked: true, emoji: "🇫🇷" }, token: guest.token });
const sw = switched.data.comments.find((c) => c.id === target.id).likes;
check("new reaction replaces the old one", sw.length === 1 && sw[0].emoji === "🇫🇷");
check("default reaction is a heart", (await call(`/parties/${eventId}/comments/${target.id}/like`, { method: "PUT", body: { liked: true }, token: host.token })).data.comments.find((c) => c.id === target.id).likes.some((l) => l.name === "Host" && l.emoji === "❤️"));
check("non-emoji reaction rejected", (await call(`/parties/${eventId}/comments/${target.id}/like`, { method: "PUT", body: { liked: true, emoji: "<b>x" }, token: guest.token })).status === 400);
check("like unknown comment -> 404", (await call(`/parties/${eventId}/comments/nope/like`, { method: "PUT", body: { liked: true }, token: guest.token })).status === 404);
check("like needs a token", (await call(`/parties/${eventId}/comments/${target.id}/like`, { method: "PUT", body: { liked: true } })).status === 401);

// Editing and pinning
{
  const edited = await call(`/parties/${eventId}/comments/${target.id}`, { method: "PATCH", body: { body: "Salut, modifié" }, token: host.token });
  const after = edited.data.comments?.find((c) => c.id === target.id);
  check("author edits a comment", edited.status === 200 && after?.body === "Salut, modifié" && !!after.editedAt);
  check("others cannot edit it", (await call(`/parties/${eventId}/comments/${target.id}`, { method: "PATCH", body: { body: "x" }, token: guest.token })).status === 403);
  check("empty edit rejected", (await call(`/parties/${eventId}/comments/${target.id}`, { method: "PATCH", body: { body: " " }, token: host.token })).status === 400);
  check("guest cannot pin", (await call(`/parties/${eventId}/comments/${target.id}/pin`, { method: "PUT", body: { pinned: true }, token: guest.token })).status === 403);
  const pinned = await call(`/parties/${eventId}/comments/${target.id}/pin`, { method: "PUT", body: { pinned: true }, token: host.token });
  check("host pins a comment", pinned.data.comments?.filter((c) => c.pinned).map((c) => c.id).join() === target.id);
  check("pin shows for guests", (await call(`/parties/${eventId}`, { token: guest.token })).data.comments.find((c) => c.id === target.id)?.pinned === true);
  const unpinned = await call(`/parties/${eventId}/comments/${target.id}/pin`, { method: "PUT", body: { pinned: false }, token: host.token });
  check("host unpins it", unpinned.status === 200 && !unpinned.data.comments.some((c) => c.pinned));
  check("pin unknown comment -> 404", (await call(`/parties/${eventId}/comments/nope/pin`, { method: "PUT", body: { pinned: true }, token: host.token })).status === 404);
}

// Pictures in comments (R2)
{
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
  const up = await fetch(`${base}/api/parties/${eventId}/comment-images`, { method: "POST", headers: { Authorization: `Bearer ${guest.token}`, "Content-Type": "image/jpeg" }, body: jpeg });
  const upData = await up.json();
  check("guest uploads a comment picture", up.status === 201 && upData.id);
  const fake = await fetch(`${base}/api/parties/${eventId}/comment-images`, { method: "POST", headers: { Authorization: `Bearer ${guest.token}`, "Content-Type": "image/gif" }, body: "<script>" });
  check("non-image rejected", fake.status === 415);
  check("upload needs a token", (await fetch(`${base}/api/parties/${eventId}/comment-images`, { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: jpeg })).status === 401);
  const got = await fetch(`${base}/api/parties/${eventId}/comment-images/${upData.id}`);
  check("picture is served", got.status === 200 && got.headers.get("content-type") === "image/jpeg");
  const posted = await call(`/parties/${eventId}/comments`, { method: "POST", body: { body: `Regardez !\n[img:${upData.id}:800x600]` }, token: guest.token });
  const pc = posted.data.comments.at(-1);
  await call(`/parties/${eventId}/comments/${pc.id}`, { method: "DELETE", token: guest.token });
  check("deleting the comment deletes the picture", (await fetch(`${base}/api/parties/${eventId}/comment-images/${upData.id}`)).status === 404);

  // A picture belongs to whoever uploaded it: nobody else can put it in a comment, so
  // nobody else can get it deleted.
  const mine = await (await fetch(`${base}/api/parties/${eventId}/comment-images`, { method: "POST", headers: { Authorization: `Bearer ${guest.token}`, "Content-Type": "image/jpeg" }, body: jpeg })).json();
  await call(`/parties/${eventId}/comments`, { method: "POST", body: { body: `[img:${mine.id}:800x600]` }, token: guest.token });
  const stolen = await call(`/parties/${eventId}/comments`, { method: "POST", body: { body: `[img:${mine.id}:1x1]` }, token: host.token });
  check("cannot post someone else's picture", stolen.status === 400);
  const own = await call(`/parties/${eventId}/comments`, { method: "POST", body: { body: "à moi" }, token: host.token });
  const edited = await call(`/parties/${eventId}/comments/${own.data.comments.at(-1).id}`, { method: "PATCH", body: { body: `[img:${mine.id}:1x1]` }, token: host.token });
  check("cannot edit someone else's picture in", edited.status === 400);
  check("unknown picture rejected", (await call(`/parties/${eventId}/comments`, { method: "POST", body: { body: "[img:doesnotexist1:1x1]" }, token: guest.token })).status === 400);
  check("the picture is still there", (await fetch(`${base}/api/parties/${eventId}/comment-images/${mine.id}`)).status === 200);
}

// GIFs: only when the Worker has a GIPHY key (run with scripts/fake-giphy.mjs to test them).
const gifsOn = (await call(`/parties/${eventId}`, { token: guest.token })).data.gifs;
if (gifsOn) {
  const trending = await call(`/parties/${eventId}/gifs`, { token: guest.token });
  check("gif trending works and drops bad ids", trending.status === 200 && trending.data.gifs.length > 0 && trending.data.gifs.every((g) => /^[A-Za-z0-9]+$/.test(g.id)));
  const found = await call(`/parties/${eventId}/gifs?q=danse`, { token: guest.token });
  check("gif search works", found.status === 200 && found.data.gifs[0]?.preview.startsWith("https://"));
} else {
  check("gif search off without key", (await call(`/parties/${eventId}/gifs?q=x`, { token: guest.token })).status === 503);
}
check("gif search needs a token", (await call(`/parties/${eventId}/gifs?q=x`)).status === 401);
const gifComment = await call(`/parties/${eventId}/comments`, { method: "POST", body: { body: "@Host trop bien 🎉\n[gif:abc123]" }, token: guest.token });
check("comment with mention, emoji and gif is stored as-is", gifComment.data.comments.at(-1)?.body === "@Host trop bien 🎉\n[gif:abc123]");

// Background picture
const img = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5]);
const putBg = (token, type = "image/jpeg", bytes = img) =>
  fetch(`${base}/api/parties/${eventId}/background`, { method: "PUT", headers: { "Content-Type": type, Authorization: `Bearer ${token}` }, body: bytes });
check("guest cannot set background", (await putBg(guest.token)).status === 403);
check("non-image background rejected", (await putBg(host.token, "text/html")).status === 415);
check("huge background rejected", (await putBg(host.token, "image/jpeg", new Uint8Array(1_100_000))).status === 413);
const bgSet = await putBg(host.token);
const bgData = await bgSet.json();
check("host sets background", bgSet.status === 200 && bgData.event.background_version === 1);
const bgGet = await fetch(`${base}/api/parties/${eventId}/background?v=1`);
const bgBytes = new Uint8Array(await bgGet.arrayBuffer());
check("background served as image", bgGet.headers.get("content-type") === "image/jpeg" && bgBytes.length === img.length && bgBytes[0] === 0xff);
check("join preview knows the background", (await call(`/parties/${eventId}`)).data.preview?.background_version === 1);
{
  const html = await (await fetch(`${base}/e/${eventId}`)).text();
  check("link preview uses the background picture, without a size", /<meta property="og:image" content="https?:\/\/[^"\/]+\/api\/parties\/[^"\/]+\/background\?v=1">/.test(html) && !html.includes("og:image:width"));
}
check("second upload bumps version", (await (await putBg(host.token)).json()).event.background_version === 2);
const bgDel = await call(`/parties/${eventId}/background`, { method: "DELETE", token: host.token });
check("host removes background", bgDel.data.event?.background_version === 0 && (await fetch(`${base}/api/parties/${eventId}/background`)).status === 404);
check("preview shows no background", (await call(`/parties/${eventId}`)).data.preview?.background_version === 0);
// The first two pictures used ?v=1 and ?v=2, which browsers cache for a year.
check("a new picture after removal gets a new URL", (await (await putBg(host.token)).json()).event.background_version === 3);
await call(`/parties/${eventId}/background`, { method: "DELETE", token: host.token });

// Co-hosts
check("guest cannot add a co-host", (await call(`/parties/${eventId}/guests/${host.id}/host`, { method: "PUT", body: { isHost: false }, token: guest.token })).status === 403);
check("host cannot change own role", (await call(`/parties/${eventId}/guests/${host.id}/host`, { method: "PUT", body: { isHost: false }, token: host.token })).status === 400);
const promoted = await call(`/parties/${eventId}/guests/${guest.id}/host`, { method: "PUT", body: { isHost: true }, token: host.token });
check("host makes a co-host", promoted.data.guests?.find((g) => g.id === guest.id)?.isHost === true);
check("co-host can change colors", (await call(`/parties/${eventId}/color`, { method: "PUT", body: { color: "vert" }, token: guest.token })).status === 200);
check("preview lists both hosts", (await call(`/parties/${eventId}`)).data.preview?.hostName?.includes(" et "));
check("unknown guest -> 404", (await call(`/parties/${eventId}/guests/nope/host`, { method: "PUT", body: { isHost: true }, token: host.token })).status === 404);
check("co-host removed", (await call(`/parties/${eventId}/guests/${guest.id}/host`, { method: "PUT", body: { isHost: false }, token: host.token })).data.guests?.find((g) => g.id === guest.id)?.isHost === false);

// Event colors
check("guest cannot change colors", (await call(`/parties/${eventId}/color`, { method: "PUT", body: { color: "metro" }, token: guest.token })).status === 403);
check("unknown color rejected", (await call(`/parties/${eventId}/color`, { method: "PUT", body: { color: "#ff0000" }, token: host.token })).status === 400);
const colored = await call(`/parties/${eventId}/color`, { method: "PUT", body: { color: "metro" }, token: host.token });
check("host sets colors", colored.data.event?.color === "metro");
check("join preview has the color", (await call(`/parties/${eventId}`)).data.preview?.color === "metro");
const custom = JSON.stringify({ accent: "#ff0066", bg: "#101010", card: "#202020" });
check("host sets custom colors", (await call(`/parties/${eventId}/color`, { method: "PUT", body: { color: custom }, token: host.token })).data.event?.color === custom);
check("bad custom colors rejected", (await call(`/parties/${eventId}/color`, { method: "PUT", body: { color: JSON.stringify({ accent: "red", bg: "#101010", card: "#202020" }) }, token: host.token })).status === 400);
check("extra custom keys rejected", (await call(`/parties/${eventId}/color`, { method: "PUT", body: { color: JSON.stringify({ accent: "#ff0066", bg: "#101010", card: "#202020", x: "#000000" }) }, token: host.token })).status === 400);

const otherEvent = await call("/parties", { method: "POST", body: { title: "Other", date: "2030-01-01", hostName: "X" } });
const cross = await call(`/parties/${otherEvent.data.eventId}`, { token: guest.token });
check("token does not work on another event", !!cross.data.preview);

// Duplicate guests: merge and remove
{
  const dup = (await call(`/parties/${eventId}/join`, { method: "POST", body: { name: "Guest" } })).data.guest;
  await call(`/parties/${eventId}/rsvp`, { method: "PUT", body: { status: "maybe" }, token: dup.token });
  const dupPost = await call(`/parties/${eventId}/comments`, { method: "POST", body: { body: "Je suis en double" }, token: dup.token });
  const dupComment = dupPost.data.comments.at(-1).id;
  const firstComment = dupPost.data.comments[0].id;
  await call(`/parties/${eventId}/comments/${dupComment}/like`, { method: "PUT", body: { emoji: "😂" }, token: dup.token });
  await call(`/parties/${eventId}/comments/${firstComment}/like`, { method: "PUT", body: { emoji: "🔥" }, token: dup.token });
  await call(`/parties/${eventId}/comments/${firstComment}/like`, { method: "PUT", body: { emoji: "❤️" }, token: guest.token });
  check("guest cannot remove a guest", (await call(`/parties/${eventId}/guests/${dup.id}`, { method: "DELETE", token: guest.token })).status === 403);
  check("host cannot remove self", (await call(`/parties/${eventId}/guests/${host.id}`, { method: "DELETE", token: host.token })).status === 400);
  check("merge into unknown guest -> 404", (await call(`/parties/${eventId}/guests/${dup.id}?into=nope`, { method: "DELETE", token: host.token })).status === 404);
  const merged = await call(`/parties/${eventId}/guests/${dup.id}?into=${guest.id}`, { method: "DELETE", token: host.token });
  check("host merges a duplicate", merged.status === 200 && !merged.data.guests.some((g) => g.id === dup.id));
  check("merge keeps the original's RSVP", merged.data.guests.find((g) => g.id === guest.id)?.rsvp === "going");
  const moved = merged.data.comments.find((c) => c.id === dupComment);
  check("merged comment now belongs to the original", moved?.guestId === guest.id && moved.likes[0]?.guestId === guest.id);
  const first = merged.data.comments.find((c) => c.id === firstComment);
  check("original's reaction wins on a clash", first.likes.filter((l) => l.guestId === guest.id).map((l) => l.emoji).join() === "❤️");
  const asDup = await call(`/parties/${eventId}`, { token: dup.token });
  check("duplicate's link opens the original", asDup.data.me?.id === guest.id);
  check("duplicate's token lists the event in my events", (await call("/mine", { method: "POST", body: { tokens: [dup.token] } })).data.events?.[0]?.id === eventId);

  const extra = (await call(`/parties/${eventId}/join`, { method: "POST", body: { name: "Extra" } })).data.guest;
  await call(`/parties/${eventId}/comments`, { method: "POST", body: { body: "bye" }, token: extra.token });
  const gone = await call(`/parties/${eventId}/guests/${extra.id}`, { method: "DELETE", token: host.token });
  check("host removes a guest", gone.status === 200 && !gone.data.guests.some((g) => g.id === extra.id) && !gone.data.comments.some((c) => c.body === "bye"));
  const kicked = await call(`/parties/${eventId}`, { token: extra.token });
  check("removed guest's link shows they were removed", kicked.data.preview?.removed === true);
  check("removed guest cannot join again from the same browser", (await call(`/parties/${eventId}/join`, { method: "POST", body: { name: "Extra" }, token: extra.token })).status === 403);
  check("other visitors are not marked removed", (await call(`/parties/${eventId}`)).data.preview?.removed === false);
  check("removing twice -> 404", (await call(`/parties/${eventId}/guests/${extra.id}`, { method: "DELETE", token: host.token })).status === 404);
}

// Live updates: the event revision, here on a database with migration 0015 applied
// (scripts/smoke-live.mjs has the full set, on a database without the table).
{
  const poll = (rev, token = guest.token) => call(`/parties/${eventId}${rev ? `?rev=${encodeURIComponent(rev)}` : ""}`, { token });
  const rev = (await poll()).data.rev;
  const idle = await poll(rev);
  check("poll with the current revision -> only {unchanged: true}", typeof rev === "string" && idle.status === 200 && JSON.stringify(idle.data) === '{"unchanged":true}');
  check("poll with another revision -> the whole event", (await poll("1.2.3")).data.me?.id === guest.id);
  await call(`/parties/${eventId}/rsvp`, { method: "PUT", body: { status: "maybe" }, token: host.token });
  const next = await poll(rev);
  check("after a write the old revision gets the whole event and a new revision", next.data.guests?.length > 0 && typeof next.data.rev === "string" && next.data.rev !== rev);
  check("the new revision is unchanged again, for the host too", (await poll(next.data.rev)).data.unchanged === true && (await poll(next.data.rev, host.token)).data.unchanged === true);
  check("no token + current revision -> preview", !!(await call(`/parties/${eventId}?rev=${encodeURIComponent(next.data.rev)}`)).data.preview);
}

// My events + deletion
const mine = await call("/mine", { method: "POST", body: { tokens: [host.token, otherEvent.data.guest.token, "bogus"] } });
check("my events lists hosted events", mine.data.events?.length === 2 && mine.data.events.every((e) => e.isHost));
const mineGuest = await call("/mine", { method: "POST", body: { tokens: [guest.token] } });
check("my events marks joined events", mineGuest.data.events?.[0]?.id === eventId && mineGuest.data.events[0].isHost === false && mineGuest.data.events[0].rsvp === "going");
check("my events rejects bad body", (await call("/mine", { method: "POST", body: { tokens: "x" } })).status === 400);
check("guest cannot delete event", (await call(`/parties/${eventId}`, { method: "DELETE", token: guest.token })).status === 403);
check("delete without token rejected", (await call(`/parties/${eventId}`, { method: "DELETE" })).status === 401);
await call(`/parties/${eventId}/guests/${guest.id}/host`, { method: "PUT", body: { isHost: true }, token: host.token });
// The creator stays in charge: a co-host can't demote or remove them, or delete the event.
const asCoHost = (await call(`/parties/${eventId}`, { token: guest.token })).data;
check("creator is marked owner", asCoHost.guests.find((g) => g.id === host.id)?.isOwner === true && asCoHost.me.isOwner === false);
check("co-host cannot demote the creator", (await call(`/parties/${eventId}/guests/${host.id}/host`, { method: "PUT", body: { isHost: false }, token: guest.token })).status === 403);
check("co-host cannot remove the creator", (await call(`/parties/${eventId}/guests/${host.id}`, { method: "DELETE", token: guest.token })).status === 403);
check("co-host cannot merge the creator away", (await call(`/parties/${eventId}/guests/${host.id}?into=${guest.id}`, { method: "DELETE", token: guest.token })).status === 403);
check("co-host cannot delete event", (await call(`/parties/${eventId}`, { method: "DELETE", token: guest.token })).status === 403);
const removed = await call(`/parties/${eventId}`, { method: "DELETE", token: host.token });
check("creator deletes event", removed.status === 200 && removed.data.deleted === true);
check("deleted event -> 404", (await call(`/parties/${eventId}`, { token: host.token })).status === 404);
check("deleted event gone from my events", (await call("/mine", { method: "POST", body: { tokens: [host.token, guest.token] } })).data.events?.length === 0);
check("other event untouched", (await call(`/parties/${otherEvent.data.eventId}`, { token: otherEvent.data.guest.token })).data.event?.title === "Other");

check("unknown event -> 404", (await call("/parties/nope")).status === 404);
check("missing title -> 400", (await call("/parties", { method: "POST", body: { date: "2030-01-01", hostName: "X" } })).status === 400);

// After the party: the link no longer lets new people in, guests already inside keep access.
{
  const past = await call("/parties", { method: "POST", body: { title: "Past party", date: "2020-01-01", hostName: "H" } });
  const pastId = past.data.eventId;
  check("past event preview says closed", (await call(`/parties/${pastId}`)).data.preview?.closed === true);
  check("future event preview is open", (await call(`/parties/${otherEvent.data.eventId}`)).data.preview?.closed === false);
  check("joining a past event rejected", (await call(`/parties/${pastId}/join`, { method: "POST", body: { name: "Late" } })).status === 403);
  check("host of a past event still gets in", (await call(`/parties/${pastId}`, { token: past.data.guest.token })).data.me?.name === "H");
}

// Security headers
{
  const page = await fetch(base + "/e/whatever");
  const csp = page.headers.get("content-security-policy") || "";
  check("pages send a Content-Security-Policy", csp.includes("script-src 'self'") && csp.includes("frame-ancestors 'none'"));
  const apiRes = await fetch(base + "/api/parties/nope");
  check("API sends nosniff and no-framing headers", apiRes.headers.get("x-content-type-options") === "nosniff" && apiRes.headers.get("x-frame-options") === "DENY");
}

// Link previews (Open Graph tags in the HTML of /e/<id>)
{
  const meta = (html, key) => (html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)">`)) || [])[1];
  const hostile = await call("/parties", {
    method: "POST",
    body: { title: 'Fête "><script>alert(1)</script> & co', date: "2030-06-01", time: "20:00", address: "12 rue Secrete", description: "Code porte 4321", theme: "Disco secret", hostName: "Zoé <b>" },
  });
  const id = hostile.data.eventId;
  await call(`/parties/${id}/join`, { method: "POST", body: { name: "InviteCache" } });
  const page = await fetch(`${base}/e/${id}`);
  const html = await page.text();
  check("event page -> 200 html with the app", page.status === 200 && (page.headers.get("content-type") || "").includes("text/html") && html.includes('src="/app.js"'));
  check("event page keeps the Content-Security-Policy", (page.headers.get("content-security-policy") || "").includes("frame-ancestors 'none'") && page.headers.get("x-frame-options") === "DENY");
  const home = await fetch(base + "/");
  const homeHtml = await home.text();
  check("event page has the same security headers as the home page", ["content-security-policy", "x-content-type-options", "x-frame-options", "referrer-policy", "strict-transport-security"].every((h) => home.headers.get(h) && home.headers.get(h) === page.headers.get(h)));
  check("event page is not cached", page.headers.get("cache-control") === "no-cache" && !page.headers.get("etag"));
  check("og:title is the escaped event title", meta(html, "og:title") === "Fête &quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; &amp; co");
  check("<title> is escaped", html.includes("<title>Fête &quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; &amp; co · Party Invite</title>"));
  check("hostile title adds no script tag", (html.match(/<script/g) || []).length === 1 && !html.includes("<b>"));
  check("og:description has the date and the host, in French", meta(html, "og:description") === "samedi 1 juin 2030 · 20:00 — Invitation de Zoé &lt;b&gt;" && meta(html, "description") === meta(html, "og:description"));
  check("og:url is the event link, nothing more", new RegExp(`^https?://[^/]+/e/${id}$`).test(meta(html, "og:url") || ""));
  check("og:type, og:site_name, twitter:card", meta(html, "og:type") === "website" && meta(html, "og:site_name") === "Party Invite" && meta(html, "twitter:card") === "summary_large_image");
  check("default share image with its size", /^https?:\/\/[^/]+\/share\.png$/.test(meta(html, "og:image") || "") && meta(html, "og:image:width") === "1200" && meta(html, "og:image:height") === "630");
  check("nothing private in the event page", !["12 rue Secrete", "4321", "Disco secret", "InviteCache", hostile.data.guest.token, hostile.data.guest.id].some((x) => html.includes(x)));
  const withQuery = await (await fetch(`${base}/e/${id}?spotify=ok&k=abc`)).text();
  check("query string stays out of the tags", meta(withQuery, "og:url") === meta(html, "og:url") && !withQuery.includes("k=abc"));
  const en = await (await fetch(`${base}/e/${id}`, { headers: { "Accept-Language": "en-US,en;q=0.9,fr;q=0.4" } })).text();
  check("English when Accept-Language prefers it", (meta(en, "og:description") || "").includes("Invitation from Zoé") && meta(en, "og:locale") === "en_GB");
  const tr = await (await fetch(`${base}/e/${id}`, { headers: { "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8" } })).text();
  check("Turkish when Accept-Language prefers it", (meta(tr, "og:description") || "").includes("Davet eden: Zoé"));
  const de = await (await fetch(`${base}/e/${id}`, { headers: { "Accept-Language": "de-DE,de;q=0.9,fr;q=0.8,en;q=0.7" } })).text();
  check("French otherwise", (meta(de, "og:description") || "").includes("Invitation de Zoé"));

  const unknown = await fetch(`${base}/e/nope`);
  const unknownHtml = await unknown.text();
  check("unknown event -> plain app, 200, generic tags", unknown.status === 200 && unknownHtml.includes('src="/app.js"') && meta(unknownHtml, "og:title") === "Party Invite" && meta(unknownHtml, "og:description") === meta(homeHtml, "og:description") && /\/share\.png$/.test(meta(unknownHtml, "og:image") || ""));
  check("home page has static default tags", meta(homeHtml, "og:title") === "Party Invite" && meta(homeHtml, "og:image") === "https://partyinvite.app/share.png" && meta(homeHtml, "twitter:card") === "summary_large_image");
  const img = await fetch(`${base}/share.png`);
  const png = new Uint8Array(await img.arrayBuffer());
  const dv = new DataView(png.buffer);
  check("share image is a 1200x630 PNG under 300 KB", img.headers.get("content-type") === "image/png" && png.length < 300_000 && dv.getUint32(16) === 1200 && dv.getUint32(20) === 630);
  check("other pages are still static", (await fetch(`${base}/mine`)).status === 200 && (await fetch(`${base}/e/a/b`)).status === 200);
  check("POST to an event page is refused", (await fetch(`${base}/e/${id}`, { method: "POST" })).status === 405);
}

// ---------- add to calendar (.ics through a short-lived download ticket) ----------
{
  const title = "Fête d'été, chez Zoé; 🎉🥳 \\o/";
  const description = "Apportez :\n- une bouteille, des chips\n- un maillot; une serviette 🏊‍♀️\n" + "Très long texte à plier. ".repeat(12);
  const made = await call("/parties", { method: "POST", body: { title, date: "2030-07-13", time: "21:30", address: "12 rue Secrète, 75011 Paris", description, hostName: "Zoé" } });
  const id = made.data.eventId;
  const hostToken = made.data.guest.token;
  const ticketFor = (token) => call(`/parties/${id}/calendar`, { method: "POST", token });
  check("calendar ticket needs a guest", (await ticketFor()).status === 401 && (await ticketFor("nope")).status === 401);
  const ticket = await ticketFor(hostToken);
  check("calendar ticket -> 201 with a link that carries no token", ticket.status === 201 && ticket.data.url.startsWith(`/api/parties/${id}/calendar.ics?ticket=`) && !ticket.data.url.includes(hostToken) && !ticket.data.url.includes(made.data.guest.id));
  const res = await fetch(base + ticket.data.url);
  const raw = Buffer.from(await res.arrayBuffer());
  const ics = raw.toString("utf8");
  check("calendar file -> 200 text/calendar, not cached, named after the title", res.status === 200 && res.headers.get("content-type") === "text/calendar; charset=utf-8" && /no-store/.test(res.headers.get("cache-control") || "") && res.headers.get("content-disposition") === 'inline; filename="fete-d-ete-chez-zoe-o.ics"' && res.headers.get("x-content-type-options") === "nosniff");
  check("CRLF line endings only", ics.endsWith("END:VCALENDAR\r\n") && !/[^\r]\n/.test(ics) && !/\r(?!\n)/.test(ics));
  const physical = ics.split("\r\n").slice(0, -1);
  check("no line over 75 octets, some lines folded", physical.every((l) => Buffer.byteLength(l) <= 75) && physical.some((l) => l.startsWith(" ")));
  check("folding never cuts a character", !raw.toString("utf8").includes("\ufffd") && physical.every((l) => !Buffer.from(l).toString("utf8").includes("\ufffd")));
  const lines = ics.replace(/\r\n /g, "").split("\r\n"); // unfolded
  const vevent = lines.slice(lines.indexOf("BEGIN:VEVENT"), lines.indexOf("END:VEVENT"));
  const prop = (name) => vevent.find((l) => l.startsWith(name + ":") || l.startsWith(name + ";"));
  const text = (name) => prop(name).slice(prop(name).indexOf(":") + 1).replace(/\\([\\;,nN])/g, (_, ch) => (ch === "n" || ch === "N" ? "\n" : ch));
  check("calendar and event are well formed", lines[0] === "BEGIN:VCALENDAR" && lines[1] === "VERSION:2.0" && lines.some((l) => l.startsWith("PRODID:")) && ["VEVENT", "VTIMEZONE", "DAYLIGHT", "STANDARD"].every((b) => lines.filter((l) => l === `BEGIN:${b}`).length === 1 && lines.filter((l) => l === `END:${b}`).length === 1));
  check("UID from the event id, DTSTAMP in UTC", prop("UID") === `UID:${id}@partyinvite.app` && /^DTSTAMP:\d{8}T\d{6}Z$/.test(prop("DTSTAMP")));
  check("Paris wall-clock start, 4 hours, past midnight", prop("DTSTART") === "DTSTART;TZID=Europe/Paris:20300713T213000" && prop("DTEND") === "DTEND;TZID=Europe/Paris:20300714T013000" && lines.includes("TZID:Europe/Paris"));
  check("title escaped (comma, semicolon, backslash) and read back intact", prop("SUMMARY") === "SUMMARY:Fête d'été\\, chez Zoé\\; 🎉🥳 \\\\o/" && text("SUMMARY") === title);
  check("address escaped and read back intact", text("LOCATION") === "12 rue Secrète, 75011 Paris" && prop("LOCATION").includes("Secrète\\, 75011"));
  const link = text("URL");
  check("URL is the event link, nothing more", new RegExp(`^https?://[^/]+/e/${id}$`).test(link));
  check("description: details with line breaks, then the event link", text("DESCRIPTION") === `${description.trim()}\n\n${link}` && prop("DESCRIPTION").includes("Apportez :\\n- une bouteille\\, des chips\\n"));
  check("no token, guest id or personal link in the file", ![hostToken, made.data.guest.id, "#k=", "ticket"].some((x) => ics.includes(x)));

  const again = await fetch(base + ticket.data.url);
  check("the same event gives the same UID again", again.status === 200 && (await again.text()).includes(`UID:${id}@partyinvite.app`));
  for (let i = 0; i < 3; i++) await fetch(base + ticket.data.url);
  check("a ticket stops working after 5 downloads", (await fetch(base + ticket.data.url)).status === 403);
  check("wrong, missing or foreign ticket -> 403", (await fetch(`${base}/api/parties/${id}/calendar.ics?ticket=${"a".repeat(32)}`)).status === 403 && (await fetch(`${base}/api/parties/${id}/calendar.ics`)).status === 403 && (await fetch(`${base}/api/parties/${id}/calendar.ics?ticket=${encodeURIComponent(hostToken)}`)).status === 403);
  const second = (await call("/parties", { method: "POST", body: { title: "Autre", date: "2030-07-14", hostName: "Max" } })).data;
  const other = await call(`/parties/${second.eventId}/calendar`, { method: "POST", token: second.guest.token });
  check("a ticket of another event doesn't open this one", other.status === 201 && (await fetch(base + other.data.url.replace(second.eventId, id))).status === 403 && (await fetch(base + other.data.url)).status === 200);
  check("a guest of another event gets no ticket here", (await ticketFor(second.guest.token)).status === 401);
  check("unknown event -> 404", (await fetch(`${base}/api/parties/nope/calendar.ics?ticket=${"a".repeat(32)}`)).status === 404);

  // Winter time, and an event without a time: a whole day, ending the next day (here across a year end).
  const fileAfter = async (patch) => {
    await call(`/parties/${id}`, { method: "PATCH", body: patch, token: hostToken });
    const t = await ticketFor(hostToken);
    return (await (await fetch(base + t.data.url)).text()).replace(/\r\n /g, "").split("\r\n");
  };
  const winter = await fileAfter({ date: "2030-12-31", time: "22:00" });
  check("winter date: same wall clock, end on the next day and year", winter.includes("DTSTART;TZID=Europe/Paris:20301231T220000") && winter.includes("DTEND;TZID=Europe/Paris:20310101T020000"));
  const allDay = await fileAfter({ date: "2030-12-31", time: "", address: "", description: "" });
  check("no time: all-day event, no time zone block, no LOCATION", allDay.includes("DTSTART;VALUE=DATE:20301231") && allDay.includes("DTEND;VALUE=DATE:20310101") && !allDay.includes("BEGIN:VTIMEZONE") && !allDay.some((l) => l.startsWith("LOCATION")));
  check("no details: the description is just the link", allDay.some((l) => /^DESCRIPTION:https?:\/\/[^/]+\/e\/[\w-]+$/.test(l)));
}

// "Qui apporte quoi ?": the shared list of things to bring
{
  const made = (await call("/parties", { method: "POST", body: { title: "Pique-nique", date: "2030-08-01", hostName: "Hôte" } })).data;
  const id = made.eventId;
  const boss = made.guest;
  const join = async (name) => (await call(`/parties/${id}/join`, { method: "POST", body: { name } })).data.guest;
  const [ana, bob] = [await join("Ana"), await join("Bob")];
  const add = (text, token) => call(`/parties/${id}/items`, { method: "POST", body: { text }, token });
  const claim = (itemId, claimed, token) => call(`/parties/${id}/items/${itemId}/claim`, { method: "PUT", body: { claimed }, token });
  const del = (itemId, token) => call(`/parties/${id}/items/${itemId}`, { method: "DELETE", token });
  const items = async (token = boss.token) => (await call(`/parties/${id}`, { token })).data.items;
  const byText = (list, text) => list.find((i) => i.text === text);

  check("a new event has an empty list", (await items()).length === 0);
  const chips = await add("  Chips  ", boss.token);
  check("host adds an item (trimmed)", chips.status === 201 && chips.data.items.length === 1 && chips.data.items[0].text === "Chips" && chips.data.items[0].addedBy?.id === boss.id && chips.data.items[0].claimedBy === null);
  const hostile = '<img src=x onerror=alert(1)>';
  const ice = await add(hostile, ana.token);
  check("guest adds an item, text stored as typed", ice.status === 201 && byText(ice.data.items, hostile)?.addedBy?.name === "Ana");
  check("line breaks become spaces", byText((await add("Jus\n de   pomme", bob.token)).data.items, "Jus de pomme")?.addedBy?.id === bob.id);
  check("empty item -> 400", (await add("   ", ana.token)).status === 400 && (await add(undefined, ana.token)).status === 400 && (await add(12, ana.token)).status === 400);
  check("80 characters ok, 81 -> 400", (await add("x".repeat(80), boss.token)).status === 201 && (await add("x".repeat(81), boss.token)).status === 400);
  check("adding needs a token of this event", (await add("Pain")).status === 401 && (await add("Pain", host.token)).status === 401);
  check("unknown event -> 404", (await call("/parties/nope/items", { method: "POST", body: { text: "Pain" }, token: boss.token })).status === 404);
  check("the public preview has no list", (await call(`/parties/${id}`)).data.items === undefined && !JSON.stringify((await call(`/parties/${id}`)).data).includes("Chips"));
  const page = await (await fetch(`${base}/e/${id}`)).text();
  check("the link-preview page has no item", !page.includes("Chips") && !page.includes("onerror"));

  let list = await items(ana.token);
  const [chipsId, iceId, juiceId, longId] = ["Chips", hostile, "Jus de pomme", "x".repeat(80)].map((text) => byText(list, text).id);
  // Two people tap "Je m'en occupe" at the same moment: one gets it.
  const race = await Promise.all([claim(chipsId, true, ana.token), claim(chipsId, true, bob.token)]);
  list = await items();
  const winner = byText(list, "Chips").claimedBy;
  check("two claims at once: one wins, the other gets 409", race.map((r) => r.status).sort().join() === "200,409" && [ana.id, bob.id].includes(winner?.id));
  const [won, lost] = winner.id === ana.id ? [ana, bob] : [bob, ana];
  check("the refused claim explains why", typeof race.find((r) => r.status === 409).data.error === "string");
  check("claimed items come after the free ones, with the claimer's name", list.at(-1).text === "Chips" && winner.name === (won === ana ? "Ana" : "Bob") && list.slice(0, -1).every((i) => !i.claimedBy));
  check("claiming again what is already mine is fine", (await claim(chipsId, true, won.token)).status === 200);
  check("bad claim body -> 400", (await claim(chipsId, "yes", won.token)).status === 400);
  check("claim without token -> 401", (await claim(chipsId, true)).status === 401);
  check("claim on an unknown item -> 404", (await claim("nope", true, ana.token)).status === 404);
  check("a guest cannot release someone else's claim", (await claim(chipsId, false, lost.token)).status === 403 && byText(await items(), "Chips").claimedBy?.id === won.id);
  check("the adder cannot delete once someone else has it", (await claim(juiceId, true, ana.token)).status === 200 && (await del(juiceId, bob.token)).status === 403 && !!byText(await items(), "Jus de pomme"));
  check("a guest cannot delete another's item", (await del(longId, ana.token)).status === 403 && (await del(longId)).status === 401);
  const released = await claim(chipsId, false, won.token);
  check("releasing my own claim", released.status === 200 && byText(released.data.items, "Chips").claimedBy === null);
  check("releasing a free item is fine", (await claim(chipsId, false, lost.token)).status === 200);
  const hostRelease = await claim(juiceId, false, boss.token);
  check("a host releases anyone's claim", hostRelease.status === 200 && byText(hostRelease.data.items, "Jus de pomme").claimedBy === null);
  await claim(juiceId, true, bob.token);
  check("the adder deletes their own item, also when they claimed it", (await del(juiceId, bob.token)).status === 200 && !byText(await items(), "Jus de pomme"));
  check("deleting twice -> 404", (await del(juiceId, bob.token)).status === 404);
  await claim(iceId, true, bob.token);
  const hostDel = await del(iceId, boss.token);
  check("a host deletes any item, claimed or not", hostDel.status === 200 && !byText(hostDel.data.items, hostile));
  const elsewhere = (await call(`/parties/${otherEvent.data.eventId}/items`, { method: "POST", body: { text: "Ailleurs" }, token: otherEvent.data.guest.token })).data.items[0].id;
  check("an item of another event can't be claimed or deleted from here", (await claim(elsewhere, true, boss.token)).status === 404 && (await del(elsewhere, boss.token)).status === 404);

  // Merge: the duplicate's items and claims move to the original. Remove: items stay, claims are freed.
  const dup = await join("Ana");
  await add("Glaçons", dup.token);
  await claim(chipsId, true, dup.token);
  const merged = await call(`/parties/${id}/guests/${dup.id}?into=${ana.id}`, { method: "DELETE", token: boss.token });
  check("merge moves items and claims to the original", merged.status === 200 && byText(merged.data.items, "Glaçons")?.addedBy?.id === ana.id && byText(merged.data.items, "Chips")?.claimedBy?.id === ana.id);
  const leaver = await join("Léo");
  await add("Gobelets", leaver.token);
  await claim(longId, true, leaver.token);
  const gone = await call(`/parties/${id}/guests/${leaver.id}`, { method: "DELETE", token: boss.token });
  check("removing a guest keeps their items and frees their claims", gone.status === 200 && byText(gone.data.items, "Gobelets")?.addedBy === null && byText(gone.data.items, "x".repeat(80))?.claimedBy === null);
  check("an item whose adder left: only a host deletes it", (await del(byText(gone.data.items, "Gobelets").id, ana.token)).status === 403 && (await del(byText(gone.data.items, "Gobelets").id, boss.token)).status === 200);

  // 100 items per event (each guest may add 30 a minute, so several guests fill the list).
  const fillers = [bob, await join("F1"), await join("F2"), await join("F3")];
  let n = (await items()).length;
  let filled = true;
  for (let i = 0; n < 100; i++, n++) filled = (await add(`Truc ${i}`, fillers[i % fillers.length].token)).status === 201 && filled;
  check("the list fills up to 100 items", filled && (await items()).length === 100);
  check("the 101st item -> 409", (await add("En trop", ana.token)).status === 409 && (await items()).length === 100);
  check("deleting the event still works with a full list", (await call(`/parties/${id}`, { method: "DELETE", token: boss.token })).status === 200 && (await add("Après", boss.token)).status === 404);
}

// Comments older than the latest 200: the event carries the latest 200 ("commentsMore" says there
// are older ones) and GET …/comments?before=<seq>&limit= pages back. 250 comments are written
// straight into the local database, through wrangler dev's local explorer API (as in
// scripts/smoke-scheduled.mjs): posting them would run into the 20-a-minute limit.
{
  const explorer = `${base}/cdn-cgi/local/explorer/api`;
  const explore = async (path, init) => {
    const res = await fetch(explorer + path, init).catch(() => null);
    const data = await res?.json().catch(() => null);
    return res?.ok && data?.success ? data : null;
  };
  const dbId = (await explore("/d1/database"))?.result?.[0]?.uuid;
  check("the local explorer API is there (needed to seed 250 comments)", !!dbId);
  const sql = async (text) => (await explore(`/d1/database/${dbId}/raw`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sql: text }) }))?.result?.[0]?.results?.rows;
  const { eventId, guest: host } = (await call("/parties", { method: "POST", body: { title: "Beaucoup de commentaires", date: "2030-06-01", hostName: "Host" } })).data;
  const C = `/parties/${eventId}/comments`;
  const me = (await call(`/parties/${eventId}`, { token: host.token })).data.me;
  await call(C, { method: "POST", body: { body: "Le tout premier" }, token: host.token });
  const earlier = (await sql(`SELECT COUNT(*) FROM comments WHERE event_id = '${eventId}'`))?.[0]?.[0];
  await sql(
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 250)
     INSERT INTO comments (id, event_id, guest_id, body, created_at)
     SELECT 'seed' || printf('%04d', i), '${eventId}', '${me.id}', 'Ancien ' || i, datetime('now', '-' || (300 - i) || ' minutes') FROM n ORDER BY i`,
  );
  const total = earlier + 250;
  const full = (await call(`/parties/${eventId}`, { token: host.token })).data;
  const ascending = (list) => list.every((c, i) => Number.isInteger(c.seq) && (i === 0 || c.seq > list[i - 1].seq));
  check("the event carries the latest 200 comments, oldest first", full.comments.length === 200 && full.comments[0].body === "Ancien 51" && full.comments.at(-1).body === "Ancien 250" && ascending(full.comments));
  check("and says older ones exist", full.commentsMore === true && Array.isArray(full.commentRefs));
  const latest = (await call(C, { token: host.token })).data;
  check("GET comments without a cursor: the same page", latest.comments.length === 200 && latest.comments[0].id === full.comments[0].id && latest.commentsMore === true);

  const page1 = await call(`${C}?before=${full.comments[0].seq}&limit=30`, { token: host.token });
  check("the page before the oldest one held", page1.status === 200 && page1.data.comments.length === 30 && page1.data.comments[0].body === "Ancien 21" && page1.data.comments.at(-1).body === "Ancien 50" && page1.data.commentsMore === true);
  check("same shape as the event's comments", Object.keys(page1.data.comments[0]).sort().join() === Object.keys(full.comments[0]).sort().join());
  // Page back to the very first comment.
  const all = [...page1.data.comments, ...full.comments];
  let more = page1.data.commentsMore;
  let pages = 0;
  while (more && pages++ < 20) {
    const page = (await call(`${C}?before=${all[0].seq}&limit=30`, { token: host.token })).data;
    all.unshift(...page.comments);
    more = page.commentsMore;
  }
  check("paging back reaches the first comment: every comment once, in order", all.length === total && new Set(all.map((c) => c.id)).size === total && ascending(all) && more === false);
  check("nothing before the first comment", (await call(`${C}?before=${all[0].seq}`, { token: host.token })).data.comments.length === 0);
  check("limit is capped at 200", (await call(`${C}?before=${full.comments.at(-1).seq}&limit=5000`, { token: host.token })).data.comments.length === 200);
  check("a bad cursor or limit -> 400", (await call(`${C}?before=abc`, { token: host.token })).status === 400 && (await call(`${C}?limit=0`, { token: host.token })).status === 400 && (await call(`${C}?before=-3`, { token: host.token })).status === 400);
  check("older pages need a token", (await call(`${C}?before=${full.comments[0].seq}`)).status === 401);
  check("reading a page leaves the revision alone", (await call(`/parties/${eventId}?rev=${encodeURIComponent(full.rev)}`, { token: host.token })).data.unchanged === true);

  // Reply to, react to, pin, edit and delete comments that are older than the page.
  const replied = await call(C, { method: "POST", body: { body: "[reply:seed0003]\nRéponse à un ancien" }, token: host.token });
  check("a reply to an old comment comes with the comment it quotes", replied.status === 201 && replied.data.comments.length === 200 && replied.data.commentRefs.some((c) => c.id === "seed0003" && c.body === "Ancien 3") && !replied.data.comments.some((c) => c.id === "seed0003"));
  check("the reply counts in the 200: the page moved on by one", replied.data.comments[0].body === "Ancien 52" && replied.data.commentsMore === true);
  const liked = await call(`${C}/seed0002/like`, { method: "PUT", body: { liked: true, emoji: "🎉" }, token: host.token });
  const old = async (id) => (await call(`${C}?before=${all.find((c) => c.id === "seed0010").seq}`, { token: host.token })).data.comments.find((c) => c.id === id);
  check("reacting to an old comment", liked.status === 200 && (await old("seed0002"))?.likes?.[0]?.emoji === "🎉");
  const pinned = await call(`${C}/seed0002/pin`, { method: "PUT", body: { pinned: true }, token: host.token });
  check("pinning an old comment: it comes with the page", pinned.status === 200 && pinned.data.commentRefs.some((c) => c.id === "seed0002" && c.pinned === true) && !pinned.data.comments.some((c) => c.pinned));
  check("and with the event", (await call(`/parties/${eventId}`, { token: host.token })).data.commentRefs.filter((c) => c.pinned).map((c) => c.id).join() === "seed0002");
  check("an old page shows it pinned", (await old("seed0002"))?.pinned === true);
  const edited = await call(`${C}/seed0004`, { method: "PATCH", body: { body: "Ancien 4, modifié" }, token: host.token });
  const after = await old("seed0004");
  check("editing an old comment", edited.status === 200 && after?.body === "Ancien 4, modifié" && !!after.editedAt);
  const deleted = await call(`${C}/seed0003`, { method: "DELETE", token: host.token });
  check("deleting an old comment: gone from its page, and no longer quoted", deleted.status === 200 && !(await old("seed0003")) && !deleted.data.commentRefs.some((c) => c.id === "seed0003") && (await old("seed0005"))?.body === "Ancien 5");
  await call(`${C}/seed0002/pin`, { method: "PUT", body: { pinned: false }, token: host.token });
  check("unpinned: nothing extra comes with the page", (await call(C, { token: host.token })).data.commentRefs.length === 0);
}

{
  // The site owner's dashboard is off without the ADMIN_TOKEN secret: it answers like any unknown
  // path, key or not (scripts/smoke-admin.mjs checks it when it is on).
  const off = await call("/admin/dashboard");
  if (off.status === 401) console.log("skip the dashboard's off switch (this server has an ADMIN_TOKEN)");
  else check("no ADMIN_TOKEN: the dashboard does not exist, key or not", off.status === 404 && (await call("/admin/dashboard", { token: "some-key-some-key-some-key" })).status === 404);
}

const spa = await fetch(base + `/e/${eventId}`);
check("event URL serves the app", spa.status === 200 && (await spa.text()).includes("app.js"));

console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
