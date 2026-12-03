# Party Invite

A private mini social space for each real-life event. The host creates an event and
gets one link to share on WhatsApp, Instagram, etc. Guests open it, type their name
once and they're in. No accounts, no app. The browser remembers them, so opening the
link again goes straight into the event.

**MVP so far:** create event (title, date, time, address, details), unguessable share
link, join with a name, remembered return visits, guest list, RSVP (going / maybe /
can't go), map link for the address, host can edit details, "Your events" list on the
home page (stored in the browser), theme / dress code, Spotify playlist link with an
embedded player and a message for guests, comment wall (refreshes every 8 seconds),
guests add songs to the host's Spotify playlist from the app (no Spotify account needed),
guests say who comes with them (+1/+N, names optional; companions count in the totals and show in the guest list; the host sets how many each guest may bring),
host can remove a guest or merge a duplicate guest into the original (comments, reactions, songs and RSVP move over; the duplicate's link keeps opening the original via `guest_aliases`),
once the party is over (noon Paris time the day after the event date) the link stops letting new people join: only guests already inside (anyone who joined with their name, whatever their RSVP) can still open the page, and the join screen says the party is over,
the host can close the event to new guests at any time ("Fermer l'événement aux nouveaux invités", in the "Invitez du monde" card): the link then lets nobody new join, people already in keep access, and the join screen says joining is closed,
a personal link ("Mon lien personnel", at the bottom of the event page) that opens the event as you on another phone or browser, also after the party is over,
app in French, English and Turkish (FR / EN / TR switch), host-chosen colors and background picture via floating organizer-only buttons (resized in the browser, stored in D1).

link previews in chat apps (the event's title, date, host and picture when the link is pasted in WhatsApp, iMessage, Instagram…).

"Ajouter au calendrier" for hosts and guests inside the event (in the address/details card, until the party is over): the phone's calendar through an `.ics` file, or Google Calendar. See "Add to calendar" below.

"Qui apporte quoi ?": a shared list of things to bring, inside the event (hosts and guests add items, one person takes each: "Je m'en occupe"). See "Who brings what" below.

"Confidentialité": a short privacy note at `/confidentialite`, linked from the bottom of the home page, the join screen, "Mes événements" and the event page. See "Privacy note" below.

A nightly housekeeping (Cron Trigger) deletes expired technical rows; it can also delete old events, which is **off by default**. See "Housekeeping and retention" below.

A dashboard for the person who runs the site, at `/admin`: which events exist and how much is stored, as titles, dates and counts only. **Off by default.** See "Site owner's dashboard" below.

**Next:** polish.

## Languages

The app speaks French, English and Turkish. The language is picked in the browser: the
FR / EN / TR switch in the top bar wins (saved in `localStorage` under `party-invite:lang`),
otherwise the first French, English or Turkish entry in `navigator.languages` decides, and
English when there is none. Switching redraws the page, no reload.

The French text stays in `public/app.js`; the English and the Turkish live in
`public/i18n.js` (the `EN` and `TR` maps), keyed by the French. Any new text people see must
go through `t("Texte français")` (placeholders: `t("Salut {name}", { name })`; plurals:
`tn(n, "{n} photo", "{n} photos")`) and get an entry in both `EN` and `TR`, with the same
placeholders. Missing entries fall back to French and are listed in `__missingEn` (English)
or `__missingTr` (Turkish) in the browser console. Data people type (titles, names, comments)
is never translated.

Plurals: French uses the plural from 2, English for anything but 1. Turkish keeps the noun
singular after a number ("3 fotoğraf"), so `tn` always takes the singular text there; give
both the singular and the plural key the same Turkish text. Avoid case endings on names in
Turkish (`"{name} ile"`, `"{name} adlı kişiyi"`), since they depend on the name.

The app sends `X-Lang: fr|en|tr` with every API call. Server errors are French by default:
`throw new HttpError(status, "Message", "English message", "Türkçe mesaj")`, and the error
handler in `src/index.ts` returns the English one when the request says `X-Lang: en`, the
Turkish one for `X-Lang: tr` (French when a translation is missing). Field names used in
those messages are in `LABELS`, in the three languages. Spotify-side text (the playlist the
app creates) stays in French.

## Stack

- **Cloudflare Workers** with static assets: `src/index.ts` (Hono) serves `/api/*`,
  everything else is the single-page app in `public/` (plain JS, no build step). The Worker
  also answers `/e/*` (both are listed in `run_worker_first` in `wrangler.jsonc`), only to fill
  in the link-preview tags of the same `index.html`: see "Link previews" below.
- **Cloudflare D1** (SQLite) for events and guests: `migrations/`.
- **Identity:** joining returns a random token. The browser keeps it in `localStorage`
  and sends it as `Authorization: Bearer …`; the server stores only its SHA-256 hash.
  Tokens are scoped to one event.
- **Personal link:** `/e/<event id>#k=<token>` carries a guest's own token to another phone or
  browser (or back into one whose storage was cleared). The browser builds it from the token it
  holds ("Mon lien personnel" at the bottom of the event page, with Copy and Share); the fragment
  is never sent to the server, so there is no server code for it. Opening one takes the fragment
  out of the address bar at once, tries the token with `GET /api/parties/:id` and, if the server
  answers with the full event, saves it like a join (`openPersonalLink` in `public/app.js`). It asks
  before replacing another identity that still works in that browser. A token the server doesn't
  know (removed guest, deleted event, damaged link) changes nothing: the usual join, "party is over"
  or "you were removed" screen shows. It works after the party is over, since a token stays valid.
  Anyone holding the link can act as that guest, and there is no way yet to cancel one short of the
  host removing the guest.

## Link previews (Open Graph)

Chat apps read a pasted link's preview from the HTML, without running JavaScript. So for
`GET /e/<event id>` the Worker (`eventPage` in `src/index.ts`) fetches the usual shell
(`public/index.html`) through the `ASSETS` binding and rewrites the tags that are already in
it with HTMLRewriter: `<title>`, `description`, `og:title` (the event title), `og:description`
("samedi 1 juin 2030 · 20:00 — Invitation de Zoé"), `og:url` (the link without query or
fragment), `og:image`, `og:locale`, plus `robots: noindex`. Everything else (`/`, `/mine`,
scripts, styles) is still served straight from `public/`, and `index.html` carries the generic
tags the home page shows.

- **Only public data**: what the join screen already shows to anyone with the link (title,
  date, time, host names, background picture). Never the address, the details or the guests.
  A personal link's token is in the fragment, which the server never sees.
- **Picture**: the event's background picture when it has one
  (`/api/parties/:id/background?v=<version>`, already public), otherwise `public/share.png`
  (1200×630). The size tags are only sent for `share.png`.
- **Language**: French, unless `Accept-Language` (or `X-Lang`) puts English or Turkish first.
  Preview crawlers usually send neither, so previews are in French.
- **Escaping**: titles and names are escaped before they go in the page (`npm run smoke`
  checks a title with `"><script>` and `&`).
- **Headers and cache**: the response keeps the headers `public/_headers` puts on the shell
  (CSP and friends; the smoke test compares them with the home page's), and is sent with
  `Cache-Control: no-cache` and no ETag, so a title edit or an app update shows up at once.
  Chat apps keep their own copy of a preview for a while (WhatsApp: per chat, for days).
- **Unknown event** (or a database error): the plain shell with the generic tags and status
  200, as before; the app shows its own "not found".
- Absolute URLs use the address the request came in on. Under `wrangler dev` that reads
  `http://partyinvite.app/…` because of the custom-domain `routes`; nothing is fetched from it.

To change `share.png`, keep it 1200×630 and under about 300 KB (WhatsApp skips heavy pictures).

## Add to calendar

The dialog offers two choices, both built from the event's Paris wall-clock date and time. With
a time the event lasts 4 hours (no end time is stored); without one it is an all-day event.

- **Phone calendar (`.ics`)**: `src/ics.ts` builds the file (stable `UID` per event so adding it
  again updates the entry, `DTSTART;TZID=Europe/Paris` with a `VTIMEZONE` block, escaped text,
  CRLF, lines folded at 75 octets). The description ends with the event link `/e/<id>`, never a
  personal link. Phones handle a real `text/calendar` page far better than a file made in the
  page (iOS shows its "add to calendar" sheet), and a link can't send the `Authorization` header,
  so the app first asks for a download ticket with the guest token
  (`POST /api/parties/:id/calendar`) and then sends the browser to
  `/api/parties/:id/calendar.ics?ticket=…`. A ticket is random, is not the guest token, only
  opens that one file, lasts 2 minutes and 5 downloads (some browsers ask twice). Only its hash
  is stored, as a row of `rate_limits`, so there is no migration.
- **Google Calendar**: a plain link to `calendar.google.com/calendar/render?action=TEMPLATE…`
  with `dates=` and `ctz=Europe/Paris`, built in the browser (`googleCalendarUrl` in `public/app.js`).

Checks: `npm run smoke` covers the ticket and the file; nothing new is needed in the CSP.

## Who brings what ("Qui apporte quoi ?")

A card of the event page, between the guest list and the playlist (hosts can restyle and move it
like the other cards, key `items`). Only people inside the event see it: it is part of the full
event payload (`items`), never of the join-screen preview or the link-preview tags. It works
before and after the party.

- **Add**: anyone inside (host or guest) adds an item, 1 to 80 characters on one line.
- **Claim**: anyone takes a free item; one person per item. The claim is a single
  `UPDATE … WHERE claimed_by IS NULL`, so of two people tapping at once one gets it and the other
  gets a 409 ("Quelqu'un s'en occupe déjà") and the list as it now is.
- **Release**: your own claim; a host can release anyone's.
- **Delete**: a host deletes any item; the person who added an item can delete it while nobody
  else has claimed it.
- **Removed and merged guests**: removing a guest keeps what they added (shown without an adder,
  only hosts can delete it) and frees what they had claimed; merging a duplicate moves both to
  the original.
- **Live**: the title, count and list are a live block of the 8-second poll. The add field is
  outside that block, so the list keeps updating while someone types and the field is never
  replaced under their fingers.

Table `checklist_items` (migration 0014; `added_by` and `claimed_by` are `ON DELETE SET NULL`,
`event_id` is `ON DELETE CASCADE`). The Worker creates the table itself at the first write when
the migration isn't applied (`CHECKLIST_DDL` in `src/index.ts`); until then the list reads as
empty. The migration uses `IF NOT EXISTS`, so it can be applied before or after.
Checks: `npm run smoke` (permissions, the race, merge/remove, the limits).

## Live updates (the event revision)

While an event page is open it polls `GET /api/parties/:id` every 8 seconds (`liveTick` in
`public/app.js`; nothing is fetched while the tab is hidden). Most of the time nothing has
changed, so that poll is made cheap: one small database read and an 18-byte answer instead of
a dozen reads and the whole event.

- **Revision**: each event has a number in `event_revs` that goes up by one after every write.
  The full event carries it as `rev` (for example `"1234.20300601.111"`: the number, the day in
  Paris, and which optional features the site has, so a new day or a new setting of the site
  also counts as a change). The poll sends it back, `GET /api/parties/:id?rev=…`, and gets
  `{"unchanged": true}` while it is still current. Any other value, or none, gets the whole
  event as before. Both answers are sent with `Cache-Control: private, no-store`.
- **Who asks comes first**: the cheap answer is only given to a token that still opens the event
  (a guest, or the alias of a merged duplicate), checked in the same read. A removed guest, an
  unknown token or a deleted event gets exactly what it gets without `rev` (the join preview
  with `removed`, or 404), so the page still throws them out at the next poll.
- **Where the number goes up**: in one place, the middleware at the top of the routes in
  `src/index.ts`: after any `POST`/`PUT`/`PATCH`/`DELETE` under `/api/parties/:id` that wasn't
  refused (status below 400, or a 5xx that may have written something). A new route is covered
  without doing anything. The exceptions are listed in `NO_REV_BUMP` (calendar tickets, the
  Spotify consent link, comment pictures before a comment names them: nothing guests see), and
  the Spotify callback, a `GET` that writes, moves the number on by hand. A write answers with the
  new revision in `X-Event-Rev`; when it is exactly the one after the page's, the page keeps
  polling cheaply instead of fetching everything it was just sent.
- **When in doubt, everything**: no table, no row, a failed bump (it never fails the request),
  two changes at the same time, an answer that wasn't shown: the page is left without a
  revision and its next poll fetches the whole event. On top of that the page fetches the whole
  event anyway once a minute, and at once when the tab comes back or the connection returns.
  So the worst case of a missed bump is a change that shows after a minute instead of 8 seconds.
- **No migration needed**: `0015_event_revs.sql` creates the table, and the Worker creates it
  itself when it isn't there (`EVENT_REVS_DDL`); the row of an event is made the first time
  someone opens it. The migration uses `IF NOT EXISTS`, so it can be applied before or after.

Checks: `npm run smoke:live` (every kind of write, the refusals, merged and removed guests;
`npm test` runs it on a database without the table), plus a few lines in the other smoke scripts
(photos, the Spotify callback).

## Privacy note ("Confidentialité")

`/confidentialite` is a page of the app (`renderPrivacy` in `public/app.js`), served like every
other app route: the static shell with the headers of `public/_headers`, generic link-preview tags.
It says what is stored and why, what stays in the browser, who sees what, which other services are
involved, how long things are kept and how to get data removed.

- **Every sentence is a claim about the code.** Each paragraph has a `// CLAIM <name>: …` comment
  right above it in `public/app.js` saying where it was checked (`grep -n CLAIM public/app.js`).
  Change the code, change the sentence, in French and in both maps of `public/i18n.js`.
  Three claims are about Cloudflare or Spotify rather than this code and are marked
  `NOT IN THE CODE` (how Cloudflare keeps logs and backups, what Spotify does in its player), and
  the Cloudflare Web Analytics sentence is conditional because the code only allows that script
  (CSP), it doesn't load it: adjust them to what the Cloudflare account really does.
- **How long events are kept** is not written in the page: it comes from `GET /api/config`
  (`retentionDays`, `retentionGraceDays`), which reads `RETENTION_DAYS` with the same function as
  the housekeeping. Off: "events stay until their creator deletes them". On: "deleted N days after
  their date".
- **Contact line**: only when the optional `CONTACT_EMAIL` variable holds an address (set it like
  `RETENTION_DAYS`, see below). Without it nothing is shown. No address is written in the code.
- **The site owner's dashboard** (`/admin`, off by default) has its own sentence in "Qui voit
  quoi" (`CLAIM see-admin`): what it shows must stay what that sentence lists.
- No cookie banner: the site's only cookie is the 15-minute `spotify_state` one a host gets while
  connecting Spotify.

## Site owner's dashboard (`/admin`)

A page for whoever runs the site: the events of today and later, the past ones, what was added in
the last day, week and 30 days, how many rows each table holds, how many files and how heavy, and
a few settings (`renderAdmin` in `public/app.js`, `GET /api/admin/dashboard`, the report itself
in `src/admin.ts`).

- **Off by default.** It exists only when the Worker has an `ADMIN_TOKEN` secret of at least 20
  characters (dashboard → Workers → party-invite → Settings → Variables and Secrets → Secret, or
  `npx wrangler secret put ADMIN_TOKEN`). Use a long random value, e.g. the output of
  `openssl rand -base64 32`. Without it, or with a shorter one, the API answers 404 like any
  unknown path and the page says it doesn't exist. Deleting the secret switches it off again.
- **The key** is typed on the page (a password field, so a password manager can keep it) and
  sent as a `Bearer` token. The page keeps it in memory only: nothing in `localStorage`, no
  cookie, so a reload asks again. Never put it in a link: the API doesn't read the address.
- **Guessing is throttled**: 20 keys a minute per IP, the right one included (rate `admin`);
  hashes are compared in constant time.
- **What it shows is deliberately narrow**, and the privacy page says so (`CLAIM see-admin`): per
  event its title, date, time, when it was created and last used, and counts (people and their
  answers, comments, photos, songs, things to bring). **Never** an event's id (the id is the
  link, so the dashboard can't open an event), a name, an address, the details, a comment, a
  song, a list item, a token hash or a file key. `npm run smoke:admin` creates events full of
  such text and checks that none of it is in the answer. Adding a field to the report means
  changing that sentence of the privacy page, in the three languages.
- **Cost**: each load counts every table and reads up to 10 pages of the R2 bucket's listing
  (10 000 files; beyond that the page says the file numbers are a lower bound). Fine by hand,
  not something to poll: the page loads once and has an "Actualiser" button.
- Tables are found in the database rather than listed in the code: a table added by a later
  migration shows up with "not described here yet" until `TABLES` in `renderAdmin` names it.

Checks: `npm run test:admin` (the key rule, the comparison, file kinds), `npm run smoke:admin`
(by hand: `npx wrangler dev --var ADMIN_TOKEN:smoke-admin-key-0123456789` on an empty local
database, then `npm run smoke:admin`), and `npm run smoke` checks the 404 when no key is set.

## Housekeeping and retention

A Cron Trigger (`"triggers"` in `wrangler.jsonc`, every day at 03:17 UTC) runs `scheduled` →
`housekeeping` in `src/index.ts`. `npx wrangler deploy` installs the trigger with the rest of the
configuration: Workers Builds needs nothing extra. The rules themselves (which setting is accepted,
which events are due, which pictures are orphans) are pure functions in `src/housekeeping.ts`.

Each step stands alone (a missing table or a failure is noted and the next one still runs) and
the run ends with one log line of counts, e.g.
`housekeeping {"rateLimitRowsDeleted":12,"spotifyStatesDeleted":0,"retentionDays":"off","previewDays":365,"eventsOlderThanPreview":3,"orphanPicturesDeleted":0}`
(dashboard → Workers → party-invite → Logs). No title, no name, no event id is logged.

**Always on** (rows the routes already treat as expired):

1. `rate_limits`: windows that ended over two hours ago, and calendar tickets past their two minutes.
2. `spotify_states`: consent links older than 15 minutes.
3. Comment pictures that no comment names 24 hours after their upload, for 10 events picked at
   random each night (the per-guest cleanup at upload time stays as it was, after one hour).

**Deleting old events: off by default.** Nothing is deleted unless `RETENTION_DAYS` is set.

- **To switch it on**, set `RETENTION_DAYS` to a number of days, either as `"vars": { "RETENTION_DAYS": "365" }`
  in `wrangler.jsonc`, or in the dashboard (Workers → party-invite → Settings → Variables and
  Secrets) **as a Secret**: a plain-text dashboard variable is removed by the next deploy, because
  `wrangler deploy` replaces the variables with those of `wrangler.jsonc` (secrets are kept).
  A variable that disappears turns deletion off again; it never deletes anything.
- **What it does**: an event whose date is more than N days in the past (Paris date) is deleted
  completely, through `deleteEvent`, the same function as the creator's "Supprimer l'événement":
  every file under `<event id>/` in R2 (album photos, thumbnails, comment pictures), then the
  event's row and, by `ON DELETE CASCADE`, every row that belongs to it.
- **Safety**:
  - unset, empty, `0`, not a whole number, under **30** (the floor) or over 36500: off. A refused
    value is said in the log (`retentionRefused`);
  - events with no date or a date that isn't a real one are never deleted;
  - an event created, or edited by a host, in the last 30 days is never deleted, whatever its
    date (a wrong year typed today must not delete the event tonight);
  - at most 20 events per run, oldest first (`moreEventsNextRun` in the log when there are more).
- **Before switching it on**: while it is off, each run logs `eventsOlderThanPreview`, the number
  of events a 365-day setting would delete.
- The privacy page shows the setting by itself (see above).

Not cleaned by this: files in R2 whose event no longer exists in the database (the housekeeping
never deletes files on the strength of an event being absent), and album files without a row.

Checks: `npm run test:housekeeping` (the rules, with dates), `npm run smoke:scheduled` (the real
handler on a local server, fired through `wrangler dev`'s `/cdn-cgi/handler/scheduled`; rows and
files are seeded and counted through its local explorer API). `npm test` runs the smoke three
times: `RETENTION_DAYS=365`, unset, and `29`.

## Run locally

```sh
npm install
npm run db:migrate:local
npm run dev            # http://localhost:8787
npm run smoke          # in a second terminal: end-to-end API checks
npm run smoke:live     # the cheap live poll (event revision)
npm run smoke:limits   # rate limits; run it last (it uses up the quota for a minute)
npm run smoke:scheduled -- http://localhost:8787 - on   # the nightly housekeeping; needs an empty local
                       # database and `npx wrangler dev --var RETENTION_DAYS:365` (modes: on, off, floor)
npm run typecheck
```

## Tests

```sh
npm test               # everything below, about two minutes; needs Node 22.18 or newer
```

`npm test` (`scripts/test-all.mjs`) runs, in this order, and lists the failed steps at the end
(exit code 1 when there is one):

1. `tsc` type check of `src/`, and `node --check` of `public/app.js` and `public/i18n.js`.
2. Translations (`npm run check:i18n`): every French text written in a `t("…")` / `tn(…)` call
   of `public/app.js` has an English and a Turkish entry, both maps have the same keys, and
   each translation keeps its placeholders, HTML tags and edge spaces. Text that reaches `t()`
   through a variable (`RSVP_LABELS`, `CARDS`…) is not seen by the first rule. An exception
   made on purpose goes in `ALLOWED` in `scripts/check-i18n.mjs`.
3. The calendar file builder (`npm run test:ics`, unit checks of `src/ics.ts`), the rules of
   the nightly housekeeping (`npm run test:housekeeping`, unit checks of `src/housekeeping.ts`)
   and those of the site owner's dashboard (`npm run test:admin`, unit checks of `src/admin.ts`).
4. The smoke scripts (`smoke`, `smoke-spotify`, `smoke-photos`, `smoke-live`, `smoke-scheduled`
   three times, see "Housekeeping and retention", `smoke-admin` on a server with an `ADMIN_TOKEN`, then `smoke-limits`), each against its own `wrangler dev` with an empty database (migrations
   applied; for `smoke-live` the `event_revs` table is dropped again, to check that the Worker
   creates it itself, as it must in production), plus the fake Spotify and GIPHY. A server per script because rate limits are counted per IP and every
   local request has the same one: sharing a server, one script would use up the next one's quota.

On Windows its servers are stopped with `taskkill` (elsewhere by signalling their process group).
It needs no Cloudflare account, no secret and no network. It picks free ports and keeps its data
in a temporary folder, so it can run while `npm run dev` is open and leaves your local database
alone; servers and temporary files are removed at the end, also after Ctrl+C.

GitHub Actions runs `npm ci` and `npm test` on every pull request and on every push to `main`
(`.github/workflows/test.yml`). There is no browser test yet: the pages themselves are checked by hand.

## Spotify (guests add songs from the app)

The host connects their Spotify account once from the event page. Guests then search
and add tracks through `/api/parties/:id/spotify/*`; the Worker calls Spotify with the
host's token, so guests need no Spotify account. If the event has no playlist link,
connecting creates a public playlist named after the event.

Setup (once):

1. Create an app at <https://developer.spotify.com/dashboard> (the owner needs Spotify
   Premium for development-mode apps). Tick **Web API**, add the redirect URI
   `https://partyinvite.app/api/spotify/callback`, and also
   `https://party-invite.<your-subdomain>.workers.dev/api/spotify/callback` so hosts on the
   old address can still connect (add preview hosts too if you test there).
2. Under **User Management**, add the Spotify account of every host who will connect
   (max 5 in development mode). Guests don't need to be listed.
3. Set Worker secrets `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` (dashboard →
   Workers → party-invite → Settings → Variables and Secrets). Without them the
   "Connecter Spotify" button is hidden and the playlist link/embed still works.

**Removing a song**: the guest who added a song, or any host, can take it out of the playlist
(trash button in "Ajoutées par les invités"; `DELETE /api/parties/:id/spotify/songs/:songId`).
Only songs added through the app are listed, so songs put in the playlist directly in Spotify
can't be removed from here. The Worker calls Spotify's "remove playlist items"
(`DELETE /playlists/{id}/items` with `{"items": [{"uri": "spotify:track:…"}]}`), with the same
permission as adding. Spotify removes a track by its URI, so every copy of it in the playlist goes:
the app never adds a track twice, but a copy the host also added by hand in Spotify goes too. A
track that is already gone from the playlist counts as removed. The song leaves the list only once
Spotify has said yes; on a refusal or a failure it stays and the person is told why.

Local test without Spotify: `npm run fake-spotify`, then
`npx wrangler dev --var SPOTIFY_CLIENT_ID:test --var SPOTIFY_CLIENT_SECRET:test --var SPOTIFY_API_URL:http://localhost:8788/v1 --var SPOTIFY_ACCOUNTS_URL:http://localhost:8788`
and `npm run smoke:spotify`.

## Comments: emojis, GIFs and @mentions

Guests can add emojis from a picker, tag someone with `@` (or the "Répondre" button), and
send GIFs. A tagged guest sees that comment highlighted. Everything lives in the existing
`comments.body` text: a GIF is stored as a `[gif:ID]` line and shown from media.giphy.com.
No database change.

Guests react to a comment with an emoji, WhatsApp-style: one reaction per guest, a new one replaces it, tapping yours again removes it (tap ＋ or long-press the comment). Stored in `comment_likes` (migrations 0006 and 0007, `emoji` column, default ❤️). The 🔔 on the event page
lists who reacted to your comments or tagged you, with a red count for anything newer than the
last time you opened it (kept in the browser next to the guest token). It is built from the
comments the page already polls every 8 seconds, so there is no separate notifications table,
and a toast pops up when something new arrives while the page is open. No phone push yet.

"Répondre" quotes the comment above the text box; the reply is stored with a first `[reply:ID]` line, shown as a quote you can tap to jump to the original, and notifies its author in the 🔔.

Guests can attach up to 4 photos or GIFs from their phone to a comment (📷, paste or drop). Photos are shrunk in the browser to about 1600px JPEG, and GIFs (4 MB max) are kept as they are so they still move. Files go to the album's R2 bucket under `<event>/c/<id>`, and the comment carries `[img:ID:WxH]` lines, so there is no extra table. Deleting the comment or the event deletes the files.

### Older comments

The event (and so the 8-second poll, and the answer to a post, a reaction, an edit…) carries the
latest 200 comments, replies included (a reply is a comment like any other). Next to them:
`commentsMore` (older ones exist; known by reading one row more) and `commentRefs`, the comments
that page points to without holding them: the pinned one and the messages its replies quote, so
the pinned banner and the quotes show even when the original is older than the page.

- **Paging back**: `GET /api/parties/:id/comments?before=<seq>&limit=<1–200>` answers the page
  right before the comment with that `seq`, in the same shape. `seq` is the comment's rowid: it
  only goes up and a deleted comment leaves a hole, so a cursor stays good whatever is deleted.
  Reading a page doesn't move the event's revision. No migration.
- **In the app**: "Voir les commentaires plus anciens" above the oldest comment loads 50 more and
  keeps the reading position. What was loaded stays in memory (`olderComments` in `public/app.js`),
  through the live poll and through redraws of the page. Tapping a quote or the pinned banner of a
  message that isn't loaded loads the pages up to it.
- **Never stale**: the loaded older comments are not patched one by one. Each time the event
  changed (a poll that brought new data, the answer to one of the person's own changes) the whole
  loaded range is fetched again, one request per 200 comments (`refreshOlder`), so an old comment
  that was edited, reacted to or deleted shows as it now is. An idle poll fetches nothing.

Checks: `npm run smoke` (250 comments written straight into the local database through
`wrangler dev`'s local explorer API, so that script needs a local server).

GIF search goes through the Worker (`GET /api/parties/:id/gifs?q=`) so the key stays secret.
Setup: create an app at <https://developers.giphy.com/dashboard/> (API, not SDK) and set its
key as the Worker secret `GIPHY_API_KEY`. Without it the GIF button is hidden. A free key
allows about 100 searches an hour; results are cached for an hour per search term.

Local test: `node scripts/fake-giphy.mjs`, then
`npx wrangler dev --var GIPHY_API_KEY:test --var GIPHY_API_URL:http://localhost:8789/v1`
and `npm run smoke`.

## Safety limits

- **Rate limits** (counters in the `rate_limits` table, see `RATES` in `src/index.ts`), per minute:
  10 new events and 30 joins per IP, 20 GIF/Spotify searches, 20 comment pictures, 20 calendar files and 30 things added to the "who brings what" list per guest;
  80 calls to GIPHY per hour for the whole site; 20 keys tried on the site owner's dashboard per IP. IPs are hashed, old counters are deleted.
  Also 500 guests per event, 60 comment pictures per guest per hour and 3000 per event.
  Pictures uploaded but never put in a comment are deleted after an hour (at that guest's next upload),
  or after a day by the nightly housekeeping.
  The Worker creates `rate_limits` and `removed_guests` itself if migration 0012 isn't applied yet.
  Rate-limit counters don't touch the event's revision (see "Live updates").
- **"Who brings what" list**: 100 items per event, 80 characters per item, 30 additions per guest
  per minute. Item text is typed by guests: it is escaped when shown. The Worker creates
  `checklist_items` itself if migration 0014 isn't applied yet.
- **Comment pictures belong to their uploader**: a comment can only carry pictures its author
  uploaded, so naming someone else's picture can't get it deleted.
- **The creator stays in charge**: co-hosts have the same powers except that they can't demote
  or remove the creator (`isOwner`, the oldest host) and can't delete the event.
- **Removed guests**: their token hashes go to `removed_guests`, so the same
  browser can't join again and sees "you were removed". A browser with no memory of the event
  (private window, other phone) can still join with the link, until a host closes the event to
  new guests (below) or the party is over.
- **Closing the event to new guests**: any host (creator or co-host) can switch it on and off
  (`PUT /api/parties/:id/join-settings`, column `events.join_locked`). While it is on, joining is
  refused with 403 and the join screen says so (`preview.locked`); guests already in, their tokens
  and their personal links keep working. The Worker adds the column itself the first time a host
  uses the setting if migration 0013 isn't applied (until then every event reads as open). On a
  database where the Worker added it, `0013_join_locked.sql` would fail with "duplicate column
  name": record it as applied instead, as its comment says.
- **Spotify**: the consent link only works in the browser that asked for it (a short-lived
  `spotify_state` cookie), and tokens are stored encrypted (AES-GCM, key derived from
  `SPOTIFY_CLIENT_SECRET`; changing that secret means hosts reconnect).
- **Headers**: pages get a Content-Security-Policy and friends from `public/_headers` (event pages too: the Worker passes the shell's headers on); API
  responses get `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy` and HSTS from the Worker.
  A new external script, font or frame host must be added to the CSP there (Cloudflare Web Analytics is allowed).
- **Background picture**: its version number only goes up (stored negative while there is no
  picture), so a URL browsers cached for a year is never reused for another picture.

## Deploy to Cloudflare

The production D1 database `party-invite` already exists (its id is in `wrangler.jsonc`)
and has `0001_init.sql` applied. `0002_theme_playlist_comments.sql` must be applied
before the deploy that adds theme, playlist and comments.

Deploys run through **Cloudflare Workers Builds**: in the Cloudflare dashboard,
Workers & Pages → Create → Import a repository → `party-invite`, keep the default
deploy command (`npx wrangler deploy`). Every push to `main` then goes live at
**<https://partyinvite.app>** and, still, at `https://party-invite.<your-subdomain>.workers.dev`.

### Domain

`partyinvite.app` is registered with Cloudflare Registrar in the same account. The
`routes` in `wrangler.jsonc` attach it and `www.partyinvite.app` to the Worker as custom
domains: the deploy creates their DNS records and HTTPS certificates. A redirect rule
(dashboard → partyinvite.app → Rules → Redirect Rules, template "Redirect from WWW to
root") sends `www` to the bare domain.

The `workers.dev` address stays deployed so links shared before the domain existed keep
working, but opening one now moves the browser to the same page on `partyinvite.app`
(`moveToNewAddress` in `public/app.js`). A guest's identity and the "Your events" list live
in the browser's storage, which belongs to one address, so the move carries them along in
the URL fragment (never sent to a server) and the new address adds the events it doesn't
already know. Guests who joined on the old address stay logged in, and hosts end up sharing
`partyinvite.app` links. Preview builds and local dev don't move.

## API

| Method | Path | Auth | What |
| --- | --- | --- | --- |
| POST | `/api/parties` | none | Create event `{title, date, time?, address?, description?, hostName}` → `{eventId, guest:{id, token}}` |
| GET | `/api/parties/:id` | optional | With a valid token: `{event, me, guests, joining: {locked}, items: [{id, text, addedBy: {id, name} \| null, claimedBy: {id, name} \| null}], …, rev}` (items: free ones first; `rev`: the event's revision, `null` if it can't be read). Without: `{preview}` for the join screen (`closed`, `locked`, `removed` say why joining is refused) |
| GET | `/api/parties/:id?rev=` | optional | The live poll: `{unchanged: true}` when the token is valid and `rev` is still the event's revision; otherwise exactly as without `rev`. See "Live updates" |
| (any write) | `/api/parties/:id…` | | Answers carry `X-Event-Rev`: the event's revision after the change (not for refused requests and the few writes guests can't see) |
| POST | `/api/parties/:id/join` | none | `{name}` → `{guest:{id, token}}`. 403 once the party is over (`preview.closed`) or while a host has closed the event to new guests (`preview.locked`) |
| PUT | `/api/parties/:id/join-settings` | host | `{locked: true \| false}`: close the event to new guests, or reopen it → full event |
| POST | `/api/parties/:id/calendar` | guest | → `{url, expiresIn}`: a short-lived link to the event's `.ics` file (see "Add to calendar") |
| GET | `/api/parties/:id/calendar.ics?ticket=` | ticket | The event as a `text/calendar` file. 403 when the ticket is unknown, expired or used up |
| PUT | `/api/parties/:id/rsvp` | guest | `{status: going \| maybe \| not_going}` |
| PATCH | `/api/parties/:id/me` | guest | Rename yourself `{name}` |
| PATCH | `/api/parties/:id` | host | Edit event fields (incl. `theme`, `playlist_url`, `playlist_note`) |
| GET | `/api/parties/:id/comments` | guest | `{comments, commentsMore, commentRefs}`: the latest 200, oldest first; each comment has a `seq`. With `?before=<seq>&limit=<1–200>`: the page right before that comment. See "Older comments" |
| POST | `/api/parties/:id/comments` | guest | `{body}` → `{comments, commentsMore, commentRefs}` (the latest 200) |
| DELETE | `/api/parties/:id/comments/:commentId` | author or host | → `{comments, commentsMore, commentRefs}` |
| POST | `/api/parties/:id/items` | guest | "Who brings what": add `{text}` (1–80 characters) → `{items}`. 409 when the list has 100 items, 429 over 30 a minute |
| PUT | `/api/parties/:id/items/:itemId/claim` | guest | `{claimed: true}` take a free item (409 when someone else has it), `{claimed: false}` release it (your own claim, or any for a host) → `{items}` |
| DELETE | `/api/parties/:id/items/:itemId` | adder or host | The adder while nobody else has claimed it, a host always → `{items}` |
| DELETE | `/api/parties/:id` | creator | Delete the event for everyone: its files in R2, then every row |
| GET | `/api/admin/dashboard` | admin key | The site owner's dashboard: `{generatedAt, today, events: {total, today, upcoming, past}, upcoming, past, activity, tables, databaseBytes, backgrounds, files, settings}`; events as `{title, date, time, createdAt, lastActivity, guests, going, maybe, notGoing, comments, photos, songs, items}`. 404 unless the `ADMIN_TOKEN` secret is set, 401 without or with a wrong key, 429 over 20 keys a minute. See "Site owner's dashboard" |
| GET | `/api/config` | none | `{retentionDays, retentionGraceDays, contactEmail}` for the privacy page (`retentionDays` 0 = no automatic deletion) |
| GET | `/api/parties/:id/background?v=` | none | The event's background picture |
| GET | `/e/:id` | none | Not an API: the app's HTML with the event's link-preview tags (see "Link previews") |
| PUT | `/api/parties/:id/background` | host | Raw JPEG/PNG/WebP body (≤ 1 MB) → full event |
| DELETE | `/api/parties/:id/background` | host | Remove the picture |
| PUT | `/api/parties/:id/color` | host | `{color}`: "", metro, bleu, vert, rose, rouge, orange, nuit |
| POST | `/api/parties/:id/spotify/connect` | host | → `{url}` Spotify consent page |
| GET | `/api/spotify/callback` | (Spotify) | OAuth return, redirects to `/e/:id?spotify=…` |
| DELETE | `/api/parties/:id/spotify` | host | Disconnect Spotify |
| GET | `/api/parties/:id/spotify/search?q=` | guest | `{tracks}` (10 max) |
| POST | `/api/parties/:id/spotify/songs` | guest | `{trackId}` → adds to the playlist, `{songs}` |
| DELETE | `/api/parties/:id/spotify/songs/:songId` | adder or host | Takes a song added through the app out of the playlist → `{songs}`. 404 unknown song, 403 someone else's, 409 Spotify disconnected, 502 when Spotify refuses or fails (the song stays) |

## Photo album

The event page has a 📸 Photos card, separate from the comments. Guests pick several photos
at once; the browser shrinks each to about 1600px JPEG (which also strips EXIF data such as
GPS position) plus a 480px thumbnail, and sends them one by one. Tapping a photo opens a
full-screen viewer (swipe or arrows) showing who posted it, with Enregistrer (download) and
Supprimer (the author, or any host). A host can tick "Ouvrir l'album aux invités seulement le
jour de la fête": guests can then add photos from the event date on (Paris time), hosts always.

Files live in R2 (binding `PHOTOS`) under `<event id>/<photo id>` and `<event id>/<photo id>.thumb`;
table `photos` (migration 0009) says who posted what, and `events.photos_party_day` holds the
setting. Images are served by `GET /api/parties/:id/photos/:photoId[?thumb=1|?download=1]`
without the guest token (like the background picture: both ids are random). Removing a guest
or deleting the event also deletes their files (album photos and comment pictures); merging a duplicate moves their photos.
Limits: 2 MB per photo, 100 photos per guest per hour, 1000 per event.

Setup (once): enable R2 in the Cloudflare dashboard (R2 Object Storage, free tier covers 10 GB),
create buckets `party-invite-photos` and `party-invite-photos-preview`, apply migration 0009.
Until the bucket binding and migration are there, the card only shows a note to hosts.
Local check: `npm run dev`, then `npm run smoke:photos`.
