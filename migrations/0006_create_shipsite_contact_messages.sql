-- 0006: the contact form's storage. POST /api/_site/contact inserts one row per
-- message; the owner's Studio inbox reads them. Rate limit (3/hour/visitor)
-- lives in usage_counters, not here.
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
