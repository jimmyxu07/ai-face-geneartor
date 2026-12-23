-- 0003: Waffo payment orders and the tier table /api/pay/plan reads.
CREATE TABLE IF NOT EXISTS pay_orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  plan_id TEXT NOT NULL,
  status TEXT NOT NULL,
  amount_usd REAL NOT NULL,
  provider_event_id TEXT UNIQUE,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS pay_orders_user_idx ON pay_orders (user_id, created_at);

CREATE TABLE IF NOT EXISTS pay_plans (
  id TEXT PRIMARY KEY,
  price_usd REAL NOT NULL,
  period TEXT NOT NULL,
  downloads_per_month INTEGER,
  cloud_generations_per_month INTEGER NOT NULL,
  hd_px INTEGER NOT NULL
);
