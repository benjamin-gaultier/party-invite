-- Tokens of guests a host removed from an event, so the same browser can't simply join
-- again with the shared link. Only the hash is kept, like in guests.token_hash.
CREATE TABLE removed_guests (
  token_hash  TEXT PRIMARY KEY,
  event_id    TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_removed_guests_event ON removed_guests(event_id);
