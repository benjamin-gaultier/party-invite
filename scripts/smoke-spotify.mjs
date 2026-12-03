// End-to-end check of "guests add songs from the app" against wrangler dev + scripts/fake-spotify.mjs.
// Usage: npm run smoke:spotify [baseUrl [fakeSpotifyUrl]]
const base = process.argv[2] || "http://localhost:8787";
const fake = process.argv[3] || "http://localhost:8788";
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
// Follows the OAuth dance by hand: our connect URL -> fake authorize -> our callback.
// `sameBrowser: false` plays someone else opening the host's consent link (no cookie).
async function connect(eventId, token, sameBrowser = true) {
  const res = await fetch(`${base}/api/parties/${eventId}/spotify/connect`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
  const cookie = (res.headers.get("set-cookie") || "").split(";")[0];
  const { url } = await res.json();
  // wrangler dev answers as the production domain (wrangler.jsonc routes), so keep only the
  // path and query of the callback and stay on the server under test.
  const loc = new URL((await fetch(url, { redirect: "manual" })).headers.get("location"));
  const toCallback = base + loc.pathname + loc.search;
  return (await fetch(toCallback, { redirect: "manual", headers: sameBrowser ? { Cookie: cookie } : {} })).headers.get("location");
}

const { data: created } = await call("/parties", { method: "POST", body: { title: "Soirée", date: "2030-06-01", hostName: "Camille" } });
const { eventId, guest: host } = created;
const { data: joined } = await call(`/parties/${eventId}/join`, { method: "POST", body: { name: "Max" } });
const guest = joined.guest;

let full = (await call(`/parties/${eventId}`, { token: guest.token })).data;
check("spotify enabled, not connected yet", full.spotify.enabled && !full.spotify.connected);
check("guest cannot connect spotify", (await call(`/parties/${eventId}/spotify/connect`, { method: "POST", token: guest.token })).status === 403);
check("search before connecting -> 409", (await call(`/parties/${eventId}/spotify/search?q=piaf`, { token: guest.token })).status === 409);

// Live updates (the event revision, see scripts/smoke-live.mjs).
const poll = async (rev, token = guest.token) => (await call(`/parties/${eventId}${rev ? `?rev=${encodeURIComponent(rev)}` : ""}`, { token })).data;
let rev = full.rev;
check("idle poll -> unchanged, with Spotify on", typeof rev === "string" && rev.endsWith("1") && (await poll(rev)).unchanged === true);
check("consent link opened in another browser is refused", (await connect(eventId, host.token, false)) === `/e/${eventId}?spotify=error`);
check("still not connected after that", !(await call(`/parties/${eventId}`, { token: host.token })).data.spotify.connected);
rev = (await poll()).rev;
const landed = await connect(eventId, host.token);
check("callback lands back on the event", landed === `/e/${eventId}?spotify=connected`);
// The callback is a GET that writes: the guest's poll must still see the connection.
const afterConnect = await poll(rev);
check("connecting Spotify shows on the guest's next poll", afterConnect.spotify?.connected === true && afterConnect.rev !== rev && afterConnect.event.playlist_url.endsWith("newplaylist123"));
rev = afterConnect.rev;
check("then the poll is unchanged again", (await poll(rev)).unchanged === true);
full = (await call(`/parties/${eventId}`, { token: guest.token })).data;
check("connected, playlist created and linked", full.spotify.connected && full.event.playlist_url === "https://open.spotify.com/playlist/newplaylist123");
check("account name shown", full.spotify.accountName === "Camille");

const search = await call(`/parties/${eventId}/spotify/search?q=piaf`, { token: guest.token });
check("guest searches songs", search.data.tracks?.[0]?.title === "La Vie en rose" && search.data.tracks[0].artists === "Édith Piaf");
check("a search leaves the revision alone", (await poll(rev, host.token)).unchanged === true);
const add = await call(`/parties/${eventId}/spotify/songs`, { method: "POST", body: { trackId: "4uLU6hMCjMI75M1A2tKUQC" }, token: guest.token });
check("guest adds a song", add.status === 201 && add.data.songs[0].addedBy === "Max");
{
  const seen = await poll(rev, host.token);
  check("a new song shows on the host's next poll", seen.spotify?.songs?.length === 1 && seen.rev !== rev);
}
const sent = await (await fetch(fake + "/__added")).json();
check("song was sent to the Spotify playlist", sent.includes("spotify:track:4uLU6hMCjMI75M1A2tKUQC"));
check("same song twice -> 409", (await call(`/parties/${eventId}/spotify/songs`, { method: "POST", body: { trackId: "4uLU6hMCjMI75M1A2tKUQC" }, token: guest.token })).status === 409);
check("unknown track -> 400", (await call(`/parties/${eventId}/spotify/songs`, { method: "POST", body: { trackId: "0000000000000000000000" }, token: guest.token })).status === 400);
check("bad track id -> 400", (await call(`/parties/${eventId}/spotify/songs`, { method: "POST", body: { trackId: "../me" }, token: guest.token })).status === 400);
check("songs need a token", (await call(`/parties/${eventId}/spotify/search?q=x`)).status === 401);

// Removing a song: the guest who added it, or a host.
{
  const songs = `/parties/${eventId}/spotify/songs`;
  const uri = (id) => `spotify:track:${id}`;
  const PIAF = "4uLU6hMCjMI75M1A2tKUQC";
  const STROMAE = "1h2xVEoJORqrg71HocgqXd";
  const playlist = async () => (await fetch(fake + "/__added")).json();
  const removals = async () => (await fetch(fake + "/__removed")).json();
  const listed = async (token = host.token) => (await call(`/parties/${eventId}`, { token })).data.spotify.songs;
  const other = (await call(`/parties/${eventId}/join`, { method: "POST", body: { name: "Zoé" } })).data.guest;
  const piaf = add.data.songs[0];
  check("a song carries its id and who added it", !!piaf.id && piaf.guestId === guest.id && piaf.trackId === PIAF);
  check("removing needs a token", (await call(`${songs}/${piaf.id}`, { method: "DELETE" })).status === 401);
  check("another guest cannot remove it -> 403", (await call(`${songs}/${piaf.id}`, { method: "DELETE", token: other.token })).status === 403);
  check("unknown song -> 404", (await call(`${songs}/nope`, { method: "DELETE", token: host.token })).status === 404);
  const elsewhere = (await call("/parties", { method: "POST", body: { title: "Ailleurs", date: "2030-06-01", hostName: "Camille" } })).data;
  check("a song can't be removed through another event -> 404", (await call(`/parties/${elsewhere.eventId}/spotify/songs/${piaf.id}`, { method: "DELETE", token: elsewhere.guest.token })).status === 404);
  check("nothing was removed by those", (await listed()).length === 1 && (await removals()).length === 0 && (await playlist()).includes(uri(PIAF)));

  // Spotify fails: the song stays, in the list and in the playlist.
  await fetch(fake + "/__fail-remove?status=500");
  const failedRemoval = await call(`${songs}/${piaf.id}`, { method: "DELETE", token: guest.token });
  check("Spotify failure -> 502 with a message", failedRemoval.status === 502 && /Spotify/.test(failedRemoval.data?.error || ""));
  check("and the song is kept", (await listed()).some((s) => s.id === piaf.id) && (await playlist()).includes(uri(PIAF)));
  await fetch(fake + "/__fail-remove?status=403");
  const refused = await call(`${songs}/${piaf.id}`, { method: "DELETE", token: guest.token });
  check("Spotify refusal (403) -> 502, song kept", refused.status === 502 && (await listed()).some((s) => s.id === piaf.id));

  // The guest who added it removes it.
  let before = (await poll()).rev;
  check("idle before the removal", (await poll(before, host.token)).unchanged === true);
  const gone = await call(`${songs}/${piaf.id}`, { method: "DELETE", token: guest.token });
  check("the guest who added a song removes it", gone.status === 200 && Array.isArray(gone.data.songs) && gone.data.songs.length === 0);
  check("Spotify was asked to remove that track", (await removals()).join() === uri(PIAF) && !(await playlist()).includes(uri(PIAF)));
  {
    const seen = await poll(before, host.token);
    check("a removal shows on the host's next poll", seen.spotify?.songs?.length === 0 && seen.rev !== before);
  }
  check("removing it again -> 404", (await call(`${songs}/${piaf.id}`, { method: "DELETE", token: guest.token })).status === 404);
  const again = await call(songs, { method: "POST", body: { trackId: PIAF }, token: guest.token });
  check("a removed song can be added again", again.status === 201 && again.data.songs.length === 1 && (await playlist()).includes(uri(PIAF)));

  // A host removes a guest's song; a guest cannot remove the host's.
  const hostSong = (await call(songs, { method: "POST", body: { trackId: STROMAE }, token: host.token })).data.songs.find((s) => s.trackId === STROMAE);
  check("guest cannot remove the host's song", (await call(`${songs}/${hostSong.id}`, { method: "DELETE", token: guest.token })).status === 403);
  const byHost = await call(`${songs}/${again.data.songs[0].id}`, { method: "DELETE", token: host.token });
  check("a host removes a guest's song", byHost.status === 200 && byHost.data.songs.map((s) => s.trackId).join() === STROMAE);
  check("only that track left the playlist", (await playlist()).join() === uri(STROMAE));

  // Already gone from the playlist (removed by hand in Spotify): still a success.
  await fetch(`${fake}/v1/playlists/newplaylist123/items`, { method: "DELETE", headers: { Authorization: "Bearer tok" }, body: JSON.stringify({ items: [{ uri: uri(STROMAE) }] }) });
  const absent = await call(`${songs}/${hostSong.id}`, { method: "DELETE", token: host.token });
  check("a track already absent from the playlist is removed from the list", absent.status === 200 && absent.data.songs.length === 0);

  // Spotify disconnected: a clear refusal, the song stays.
  const kept = (await call(songs, { method: "POST", body: { trackId: PIAF }, token: guest.token })).data.songs[0];
  await call(`/parties/${eventId}/spotify`, { method: "DELETE", token: host.token });
  const unlinked = await call(`${songs}/${kept.id}`, { method: "DELETE", token: guest.token });
  check("removing while Spotify is disconnected -> 409 with a message", unlinked.status === 409 && /Spotify/.test(unlinked.data?.error || ""));
  check("reconnecting brings the list back, with the song", (await connect(eventId, host.token)).endsWith("spotify=connected") && (await listed()).some((s) => s.id === kept.id));
}

// An existing playlist owned by someone else is refused.
const { data: other } = await call("/parties", {
  method: "POST",
  body: { title: "Autre", date: "2030-06-01", hostName: "Camille", playlist_url: "https://open.spotify.com/playlist/someoneelse1" },
});
check("playlist owned by another account -> not_owner", (await connect(other.eventId, other.guest.token)).endsWith("spotify=not_owner"));

// Changing the playlist link drops the connection.
await call(`/parties/${eventId}`, { method: "PATCH", body: { playlist_url: "https://open.spotify.com/playlist/xyz" }, token: host.token });
check("new playlist link needs reconnecting", !(await call(`/parties/${eventId}`, { token: host.token })).data.spotify.connected);
{
  const before = (await poll()).rev;
  const off = await call(`/parties/${eventId}/spotify`, { method: "DELETE", token: host.token });
  check("disconnecting Spotify moves the revision on", off.status === 200 && !(await poll(before)).unchanged);
}

console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
