-- Tokens of guests a host removed from an event, so the same browser can't simply join
-- again with the shared link. Only the hash is kept, like in guests.token_hash.
-- IF NOT EXISTS: the Worker also creates these two tables itself when they are missing.
CREATE TABLE IF NOT EXISTS removed_guests (
  token_hash  TEXT PRIMARY KEY,
  event_id    TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_removed_guests_event ON removed_guests(event_id);

-- Counters for rate limits: how many times `key` happened in the time window starting at `bucket`.
CREATE TABLE IF NOT EXISTS rate_limits (
  key     TEXT NOT NULL,
  bucket  INTEGER NOT NULL,
  count   INTEGER NOT NULL,
  PRIMARY KEY (key, bucket)
);
