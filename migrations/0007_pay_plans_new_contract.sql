-- 0007: the pricing contract's current tiers (content/pricing.json). Pro $9 a
-- month and $90 a year, each with 100 cloud renders a month; Studio $29 a
-- month and $290 a year with 500; the one-time packs are 50 renders for $19
-- and 200 for $59. There is no intro offer: the page and the checkout both
-- charge $9 for Pro's first month. Supersedes 0004's tier ids and prices.
INSERT INTO pay_plans
  (id, price_usd, period, downloads_per_month, cloud_generations_per_month, hd_px)
VALUES
  ('pro',           9,   'month', NULL, 100, 2048),
  ('pro-yearly',    90,  'year',  NULL, 100, 2048),
  ('studio',        29,  'month', NULL, 500, 2048),
  ('studio-yearly', 290, 'year',  NULL, 500, 2048),
  ('pack-50',       19,  'once',  NULL, 50,  2048),
  ('pack-200',      59,  'once',  NULL, 200, 2048)
ON CONFLICT(id) DO UPDATE SET
  price_usd = excluded.price_usd,
  period = excluded.period,
  downloads_per_month = excluded.downloads_per_month,
  cloud_generations_per_month = excluded.cloud_generations_per_month,
  hd_px = excluded.hd_px;

DELETE FROM pay_plans WHERE id IN ('pro-annual', 'studio-annual', 'hd-pack-25');
