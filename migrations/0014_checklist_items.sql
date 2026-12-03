-- "Qui apporte quoi ?": the shared list of things to bring. Anyone inside the event adds an
-- item; one guest at a time claims it (claimed_by, NULL = nobody yet).
-- A removed guest's items stay and their claims are released (ON DELETE SET NULL); the items
-- go with the event (ON DELETE CASCADE).
-- IF NOT EXISTS: the Worker also creates this table itself when it is missing
-- (CHECKLIST_DDL in src/index.ts), so this file is safe to apply before or after.
CREATE TABLE IF NOT EXISTS checklist_items (
  id          TEXT PRIMARY KEY,
  event_id    TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  text        TEXT NOT NULL,
  added_by    TEXT REFERENCES guests(id) ON DELETE SET NULL,
  claimed_by  TEXT REFERENCES guests(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_checklist_items_event ON checklist_items(event_id);
CREATE INDEX IF NOT EXISTS idx_checklist_items_added_by ON checklist_items(added_by);
CREATE INDEX IF NOT EXISTS idx_checklist_items_claimed_by ON checklist_items(claimed_by);
