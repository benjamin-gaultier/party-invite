-- The host can close the event to new guests: 1 = the shared link no longer lets anyone join
-- (guests already in keep access).
-- The Worker adds this column itself the first time a host uses the setting, if this migration
-- hasn't run. SQLite has no "ADD COLUMN IF NOT EXISTS": on a database where the Worker already
-- added it, this file fails with "duplicate column name". There, record it as applied instead:
--   INSERT INTO d1_migrations (name) VALUES ('0013_join_locked.sql');
ALTER TABLE events ADD COLUMN join_locked INTEGER NOT NULL DEFAULT 0;
