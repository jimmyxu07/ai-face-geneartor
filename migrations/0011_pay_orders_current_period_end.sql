-- 0011: explicit paid-validity timestamp on pay_orders, set at grant and
-- extended on renewal, so tierFor no longer derives validity from granted_at
-- age. A refund nulls it, ending the entitlement immediately.
ALTER TABLE pay_orders ADD COLUMN current_period_end INTEGER;
