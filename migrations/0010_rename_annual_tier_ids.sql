-- 0010: rename the yearly tier ids to the ids the pricing contract, the
-- checkout links and the Waffo product map use (pro-annual, studio-annual).
UPDATE pay_plans SET id = 'pro-annual' WHERE id = 'pro-yearly';
UPDATE pay_plans SET id = 'studio-annual' WHERE id = 'studio-yearly';
UPDATE pay_orders SET plan_id = 'pro-annual' WHERE plan_id = 'pro-yearly';
UPDATE pay_orders SET plan_id = 'studio-annual' WHERE plan_id = 'studio-yearly';
