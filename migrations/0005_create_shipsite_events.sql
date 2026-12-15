-- 0005: aggregate measurement events the page kit posts to /api/_site/events.
-- Aggregate rows only: the kit strips sid and attempt ids in aggregate mode and
-- the Worker drops any identifier it receives, so nothing personal is stored.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  created_at INTEGER NOT NULL
);
