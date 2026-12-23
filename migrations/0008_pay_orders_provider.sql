-- 0008: provider bindings on pay_orders, so the checkout route persists an
-- opaque order before the redirect and the return route and the webhook
-- share one atomic idempotent grant keyed by store + mode + provider order.
ALTER TABLE pay_orders ADD COLUMN store TEXT;
ALTER TABLE pay_orders ADD COLUMN mode TEXT;
ALTER TABLE pay_orders ADD COLUMN period TEXT;
ALTER TABLE pay_orders ADD COLUMN currency TEXT NOT NULL DEFAULT 'USD';
ALTER TABLE pay_orders ADD COLUMN provider_ref TEXT;
ALTER TABLE pay_orders ADD COLUMN provider_order_id TEXT;
ALTER TABLE pay_orders ADD COLUMN metadata TEXT;
ALTER TABLE pay_orders ADD COLUMN granted_at INTEGER;
CREATE UNIQUE INDEX IF NOT EXISTS pay_orders_provider_order
  ON pay_orders (store, mode, provider_order_id) WHERE provider_order_id IS NOT NULL;
