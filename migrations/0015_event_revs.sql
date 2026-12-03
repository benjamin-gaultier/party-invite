-- One revision number per event, moved on after every write to the event. The event page's
-- 8-second poll sends the revision it holds and gets a tiny "unchanged" answer while it still
-- matches, instead of the whole event (see "event revision" in src/index.ts).
-- The Worker creates this table itself when this migration isn't applied (EVENT_REVS_DDL),
-- so it can be applied before or after the deploy: IF NOT EXISTS makes it safe either way.
CREATE TABLE IF NOT EXISTS event_revs (
  event_id  TEXT PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
  rev       INTEGER NOT NULL
);
