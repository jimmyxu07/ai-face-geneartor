-- 0004: seed the tier table /api/pay/plan reads, from the pricing contract.
-- free $0 browser tool; pro $9/mo (intro $4 first month, ends 2027-01-10) and
-- pro-annual $90/yr; studio $24/mo and studio-annual $240/yr; 25 HD Faces $29 once.
INSERT OR IGNORE INTO pay_plans
  (id, price_usd, period, downloads_per_month, cloud_generations_per_month, hd_px)
VALUES
  ('free',          0,   'none',  NULL, 0,  512),
  ('pro',           9,   'month', 60,  10, 2048),
  ('pro-annual',    90,  'year',  60,  10, 2048),
  ('studio',        24,  'month', 200, 30, 2048),
  ('studio-annual', 240, 'year',  200, 30, 2048),
  ('hd-pack-25',    29,  'once',  25,  0,  2048);
