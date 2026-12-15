-- 0002: per-visitor / per-account usage counters. The Worker enforces plan
-- allowances here and refuses over-limit calls before any provider call.
CREATE TABLE IF NOT EXISTS usage_counters (
  visitor_id TEXT NOT NULL,
  account_id TEXT NOT NULL,
  route TEXT NOT NULL,
  period TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (visitor_id, account_id, route, period)
);
