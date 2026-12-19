-- Webhook idempotency: each provider event id is recorded once, before the
-- grant. The webhook handler refuses an id it has already seen; without this
-- table the handler's guard fails and every delivery is swallowed ungranted.
CREATE TABLE IF NOT EXISTS pay_webhook_events (
  id TEXT PRIMARY KEY,
  event_type TEXT,
  seen_at INTEGER
);
