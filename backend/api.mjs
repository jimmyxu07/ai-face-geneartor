// backend/api.mjs — the site's own Worker API: the backend contract's routes.
// The free tools run entirely in the visitor's browser and never call these;
// the routes exist for the contract: Google sign-in, the metered Replicate
// cloud-render lane (paid tiers), Waffo checkout/webhook/portal, the tier
// limits every caller may read, the contact form and the page kit's aggregate
// event intake. Missing keys degrade to the contract's not-connected states;
// nothing here ever regenerates worker.mjs — the Worker imports this module.

import { WaffoPancake, verifyWebhook } from "@waffo/pancake-ts";

const SESSION_COOKIE = "afig_session";
const STATE_COOKIE = "afig_oauth_state";
const SESSION_MAX_AGE = 30 * 86400;
const MONTH_MS = 30 * 864e5;
const YEAR_MS = 365 * 864e5;

// Intro offer from the pricing contract: Pro's first month at $4 instead of
// $9, until 2027-01-10. Clock-decided; nothing renders it while sales are
// paused, but GET /api/pay/plan answers it as the contract defines.
const INTRO_OFFER = { plan: "pro", price_usd: 4, regular_price_usd: 9, unit: "first month", ends_at: "2027-01-10T23:59:59Z" };

const PLAN_NAMES = { free: "Free", pro: "Pro", "pro-annual": "Pro Annual", studio: "Studio", "studio-annual": "Studio Annual", "hd-pack-25": "25 HD Faces" };
const PLAN_ORDER = { free: 0, pro: 1, "pro-annual": 2, studio: 3, "studio-annual": 4, "hd-pack-25": 5 };

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });

const isBrowser = (request) => (request.headers.get("accept") ?? "").includes("text/html");
const isCrawler = (request) =>
  /(Googlebot|bingbot|YandexBot|DuckDuckBot|Baiduspider|FacebookExternalHit|Twitterbot|LinkedInBot|Slackbot|WhatsApp|TelegramBot|Applebot|Amazonbot|SemrushBot|AhrefsBot|MJ12bot|PetalBot|GPTBot|ClaudeBot|PerplexityBot|Bytespider|Qwantify)/i.test(
    request.headers.get("user-agent") ?? ""
  );

const redirect = (url, headers = {}) =>
  new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store", ...headers } });

function cookieValue(request, name) {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const at = part.indexOf("=");
    if (at > -1 && part.slice(0, at).trim() === name) return decodeURIComponent(part.slice(at + 1).trim());
  }
  return null;
}

const sessionCookie = (value, maxAge) =>
  `${SESSION_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
const stateCookie = (value) =>
  `${STATE_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`;

// Rate limits are per visitor: the edge IP plus user agent, hashed once.
// No raw IP is stored anywhere.
async function visitorId(request) {
  const ip = request.headers.get("cf-connecting-ip") ?? (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() ?? "unknown";
  const ua = request.headers.get("user-agent") ?? "";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${ip}|${ua}`));
  return [...new Uint8Array(digest)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// One counter bump, race-safe without assuming which unique key 0002 declared.
async function bumpCounter(env, visitor, account, route, period) {
  const updated = await env.DB.prepare(
    `UPDATE usage_counters SET count = count + 1
     WHERE visitor_id = ?1 AND account_id = ?2 AND route = ?3 AND period = ?4 RETURNING count`
  ).bind(visitor, account, route, period).first();
  if (updated) return updated.count;
  try {
    const inserted = await env.DB.prepare(
      `INSERT INTO usage_counters (visitor_id, account_id, route, period, count) VALUES (?1, ?2, ?3, ?4, 1) RETURNING count`
    ).bind(visitor, account, route, period).first();
    return inserted?.count ?? 1;
  } catch {
    const again = await env.DB.prepare(
      `UPDATE usage_counters SET count = count + 1
       WHERE visitor_id = ?1 AND account_id = ?2 AND route = ?3 AND period = ?4 RETURNING count`
    ).bind(visitor, account, route, period).first();
    return again?.count ?? 1;
  }
}

async function rateLimited(env, request, route, limit, windowSeconds) {
  const visitor = await visitorId(request);
  const bucket = Math.floor(Date.now() / 1000 / windowSeconds);
  const count = await bumpCounter(env, visitor, "", route, `rl:${windowSeconds}:${bucket}`);
  return count > limit;
}

async function currentUser(env, request) {
  const sid = cookieValue(request, SESSION_COOKIE);
  if (!sid) return null;
  const row = await env.DB.prepare(
    `SELECT s.expires_at, u.id AS user_id, u.google_sub, u.email
     FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?1`
  ).bind(sid).first();
  if (!row || (row.expires_at && row.expires_at < Date.now())) return null;
  return row;
}

function monthKey() {
  return new Date().toISOString().slice(0, 7);
}

async function monthUsage(env, userId) {
  const row = await env.DB.prepare(
    `SELECT count FROM usage_counters WHERE visitor_id = '' AND account_id = ?1 AND route = 'render' AND period = ?2`
  ).bind(userId, monthKey()).first();
  return row?.count ?? 0;
}

function remaining(plan, used) {
  const allowance = plan?.cloud_generations_per_month ?? 0;
  return allowance > 0 ? Math.max(0, allowance - used) : 0;
}

// The visitor's active paid tier: the latest succeeded order, still inside its
// period; one-time packs stay theirs forever. No order means Free.
async function tierFor(env, userId) {
  let planId = "free";
  const order = await env.DB.prepare(
    `SELECT plan_id, created_at FROM pay_orders WHERE user_id = ?1 AND status = 'succeeded' ORDER BY created_at DESC LIMIT 1`
  ).bind(userId).first();
  if (order) {
    const age = Date.now() - (order.created_at ?? 0);
    const plan = await env.DB.prepare(`SELECT * FROM pay_plans WHERE id = ?1`).bind(order.plan_id).first();
    if (plan && (plan.period === "once" || (plan.period === "month" && age < MONTH_MS) || (plan.period === "year" && age < YEAR_MS))) {
      planId = plan.id;
    }
  }
  const row = await env.DB.prepare(`SELECT * FROM pay_plans WHERE id = ?1`).bind(planId).first();
  return row ?? { id: "free", price_usd: 0, period: "none", downloads_per_month: null, cloud_generations_per_month: 0, hd_px: 512 };
}

// Keys are picked by the environment the Worker runs in, never by which key
// it finds: production charges with the live pair, the preview with the test
// pair. A missing pair is the contract's waffo_not_connected state.
function paymentKeysFor(env) {
  const production = env.SHIPSITE_ENVIRONMENT === "production";
  const merchantId = production ? env.PAYMENT_MERCHANT_ID : env.PAYMENT_TEST_MERCHANT_ID;
  const privateKey = production ? env.PAYMENT_PRIVATE_KEY : env.PAYMENT_TEST_PRIVATE_KEY;
  if (!merchantId || !privateKey) return null;
  return { merchantId, privateKey, environment: production ? "prod" : "test" };
}

function payClient(env) {
  const keys = paymentKeysFor(env);
  if (!keys) return null;
  const client = new WaffoPancake({ merchantId: keys.merchantId, privateKey: keys.privateKey, environment: keys.environment });
  return { keys, client };
}

function googleReady(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

// ---------------------------------------------------------------- handlers

async function authConfig(env, request) {
  if (await rateLimited(env, request, "auth-config", 60, 60)) return json({ error: "rate_limited" }, 429);
  return json({ sign_in_ready: googleReady(env), google_client_id_set: Boolean(env.GOOGLE_CLIENT_ID) });
}

async function authStart(env, request) {
  if (await rateLimited(env, request, "auth-start", 10, 60)) return json({ error: "rate_limited" }, 429);
  if (!googleReady(env)) {
    if (isBrowser(request)) return redirect(new URL("/?sign_in=google_auth_not_configured", request.url).toString());
    return json({ error: "google_auth_not_configured" }, 409);
  }
  const state = crypto.randomUUID();
  const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  auth.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  auth.searchParams.set("redirect_uri", new URL("/api/auth/google/callback", request.url).toString());
  auth.searchParams.set("response_type", "code");
  auth.searchParams.set("scope", "openid email profile");
  auth.searchParams.set("state", state);
  auth.searchParams.set("prompt", "select_account");
  return redirect(auth.toString(), { "Set-Cookie": stateCookie(state) });
}

async function authCallback(env, request) {
  if (await rateLimited(env, request, "auth-callback", 10, 60)) return json({ error: "rate_limited" }, 429);
  const fail = () => {
    if (isBrowser(request)) return redirect(new URL("/?sign_in=oauth_failed", request.url).toString());
    return json({ error: "oauth_failed" }, 401);
  };
  if (!googleReady(env)) {
    if (isBrowser(request)) return redirect(new URL("/?sign_in=google_auth_not_configured", request.url).toString());
    return json({ error: "google_auth_not_configured" }, 409);
  }
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || cookieValue(request, STATE_COOKIE) !== state) return fail();
  let token;
  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: new URL("/api/auth/google/callback", request.url).toString(),
        grant_type: "authorization_code",
      }),
    });
    if (!tokenRes.ok) return fail();
    token = await tokenRes.json();
  } catch {
    return fail();
  }
  let profile;
  try {
    const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
    if (!infoRes.ok) return fail();
    profile = await infoRes.json();
  } catch {
    return fail();
  }
  const sub = profile.sub;
  const email = typeof profile.email === "string" ? profile.email : "";
  if (!sub) return fail();
  const existing = await env.DB.prepare(`SELECT id FROM users WHERE google_sub = ?1`).bind(sub).first();
  const userId = existing?.id ?? crypto.randomUUID();
  if (existing) {
    await env.DB.prepare(`UPDATE users SET email = ?2 WHERE id = ?1`).bind(userId, email).run();
  } else {
    await env.DB.prepare(`INSERT INTO users (id, google_sub, email, created_at) VALUES (?1, ?2, ?3, ?4)`)
      .bind(userId, sub, email, Date.now()).run();
  }
  const sid = crypto.randomUUID();
  await env.DB.prepare(`INSERT INTO sessions (id, user_id, expires_at) VALUES (?1, ?2, ?3)`)
    .bind(sid, userId, Date.now() + SESSION_MAX_AGE * 1000).run();
  const landing = new URL("/", request.url).toString();
  if (isBrowser(request)) return redirect(landing, { "Set-Cookie": sessionCookie(sid, SESSION_MAX_AGE) });
  return json({ redirect: "/" }, 200, { "Set-Cookie": sessionCookie(sid, SESSION_MAX_AGE) });
}

async function authMe(env, request) {
  if (await rateLimited(env, request, "auth-me", 60, 60)) return json({ error: "rate_limited" }, 429);
  const user = await currentUser(env, request);
  if (!user) return json({ signed_in: false, tier: "free", cloud_generations_remaining: 0 });
  const tier = await tierFor(env, user.user_id);
  const used = await monthUsage(env, user.user_id);
  return json({
    signed_in: true,
    email: user.email,
    tier: tier.id,
    cloud_generations_remaining: remaining(tier, used),
  });
}

async function authLogout(env, request) {
  if (await rateLimited(env, request, "auth-logout", 30, 60)) return json({ error: "rate_limited" }, 429);
  const sid = cookieValue(request, SESSION_COOKIE);
  if (sid) {
    await env.DB.prepare(`DELETE FROM sessions WHERE id = ?1`).bind(sid).run();
  }
  return json({ ok: true }, 200, { "Set-Cookie": clearSession() });
}

function clearSession() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

// POST /api/generate/hd — the paid cloud HD lane the backend contract names:
// signed-in only, metered per account per month in usage_counters BEFORE any
// provider call, generated on the plan's provider (OpenAI images, model
// gpt-image-1) with the owner's key; the b64 PNG goes straight back to the
// visitor and is never stored. While the owner has not connected the key the
// route answers the contract's 503 openai_not_connected.
async function generateHd(env, request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const user = await currentUser(env, request);
  if (!user)
    return json({ error: "auth_required", detail: "Sign in to use cloud HD generations.", next: "/pricing/" }, 401);
  if (await rateLimited(env, request, "generate-hd", 10, 60)) return json({ error: "rate_limited" }, 429);
  if (!env.OPENAI_API_KEY) return json({ error: "openai_not_connected", detail: "Cloud HD is not connected yet." }, 503);
  const tier = await tierFor(env, user.user_id);

  const description = typeof body?.description === "string" ? body.description.trim().slice(0, 400) : "";
  const allowed = ["sex", "age_band", "ethnicity", "eye_color", "hair_color", "hair_length", "emotion"];
  const attributes = {};
  for (const key of allowed) {
    const value = body?.attributes?.[key];
    if (typeof value === "string" && value.trim()) attributes[key] = value.trim().slice(0, 40);
  }
  const attrs = [
    attributes.sex, attributes.age_band, attributes.ethnicity,
    attributes.eye_color ? `${attributes.eye_color} eyes` : "",
    attributes.hair_color ? `${attributes.hair_color} hair` : "",
    attributes.hair_length ? `${attributes.hair_length} hair` : "",
    attributes.emotion ? `${attributes.emotion.replace(/^smile$/, "smiling")} expression` : "",
  ].filter(Boolean).join(", ");
  const prompt = [description || attrs, attrs, "photorealistic portrait photograph of one person, head and shoulders, natural skin texture, soft studio lighting, looking at the camera"].filter(Boolean).join(", ");

  const limit = tier.cloud_generations_per_month ?? 0;
  const used = await monthUsage(env, user.user_id);
  if (limit <= 0 || used >= limit)
    return json({ error: "quota_exhausted", detail: "This month's HD allowance is used up.", next: "/pricing/" }, 402);
  await bumpCounter(env, "", user.user_id, "generate-hd", monthKey());

  try {
    const res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ model: "gpt-image-1", prompt, size: "1024x1024", quality: "high", n: 1 }),
    });
    if (!res.ok) {
      await env.DB.prepare(
        `UPDATE usage_counters SET count = MAX(0, count - 1)
         WHERE visitor_id = '' AND account_id = ?1 AND route = 'generate-hd' AND period = ?2`
      ).bind(user.user_id, monthKey()).run();
      return json({ error: "render_failed" }, 502);
    }
    const data = await res.json();
    const b64 = data?.data?.[0]?.b64_json;
    if (typeof b64 !== "string" || !b64) return json({ error: "render_failed" }, 502);
    return json({
      id: crypto.randomUUID(),
      status: "succeeded",
      b64_png: b64,
    });
  } catch {
    await env.DB.prepare(
      `UPDATE usage_counters SET count = MAX(0, count - 1)
       WHERE visitor_id = '' AND account_id = ?1 AND route = 'generate-hd' AND period = ?2`
    ).bind(user.user_id, monthKey()).run();
    return json({ error: "render_failed" }, 502);
  }
}

// GET /api/pay/plan — the tier table any caller may read: what the Worker
// enforces, free tier included, plus the caller's own limits when signed in
// and the contract's intro offer with its clock-decided liveness.
async function payPlan(env, request) {
  if (await rateLimited(env, request, "pay-plan", 60, 60)) return json({ error: "rate_limited" }, 429);
  const rows = await env.DB.prepare(
    `SELECT id, price_usd, period, downloads_per_month, cloud_generations_per_month, hd_px
     FROM pay_plans ORDER BY CASE id WHEN 'free' THEN 0 WHEN 'pro' THEN 1 WHEN 'pro-annual' THEN 2
     WHEN 'studio' THEN 3 WHEN 'studio-annual' THEN 4 ELSE 5 END`
  ).all();
  const tiers = (rows.results ?? []).map((r) => ({
    id: r.id,
    name: PLAN_NAMES[r.id] ?? r.id,
    price_usd: r.price_usd,
    period: r.period,
    downloads_per_month: r.downloads_per_month ?? null,
    cloud_generations_per_month: r.cloud_generations_per_month ?? 0,
    hd_px: r.hd_px,
  }));
  const plans = Object.fromEntries(tiers.map((t) => [t.id, {
    price_usd: t.price_usd,
    period: t.period,
    downloads_per_month: t.downloads_per_month,
    cloud_generations_per_month: t.cloud_generations_per_month,
    hd_px: t.hd_px,
  }]));
  const user = await currentUser(env, request);
  let paid = false;
  let plan = "free";
  let limits = plans.free;
  let used = { render: { month: monthKey(), count: 0 } };
  if (user) {
    const tier = await tierFor(env, user.user_id);
    plan = tier.id;
    paid = tier.price_usd > 0;
    limits = {
      downloads_per_month: tier.downloads_per_month ?? null,
      cloud_generations_per_month: tier.cloud_generations_per_month ?? 0,
      hd_px: tier.hd_px,
    };
    used = { render: { month: monthKey(), count: await monthUsage(env, user.user_id) } };
  }
  const active = Date.now() < Date.parse(INTRO_OFFER.ends_at);
  return json({ tiers, plans, paid, plan, limits, used, offers: active ? [{ ...INTRO_OFFER, active: true }] : [] });
}

// GET /api/pay/checkout — a browser that is not signed in goes through Google
// sign-in first (contract: sign_in_required_first); a script gets the 409.
// A crawler never gets as far as a price.
async function payCheckout(env, request) {
  if (isCrawler(request)) return json({ error: "not_available" }, 403);
  if (await rateLimited(env, request, "pay-checkout", 10, 60)) return json({ error: "rate_limited" }, 429);
  const url = new URL(request.url);
  const planId = url.searchParams.get("plan");
  const plan = planId ? await env.DB.prepare(`SELECT * FROM pay_plans WHERE id = ?1`).bind(planId).first() : null;
  if (!plan || plan.price_usd <= 0) {
    if (isBrowser(request)) return redirect(new URL("/pricing/", request.url).toString());
    return json({ error: "invalid_plan" }, 400);
  }
  const user = await currentUser(env, request);
  if (!user) {
    if (isBrowser(request)) return redirect(new URL("/api/auth/google/start", request.url).toString());
    return json({ error: "sign_in_required_first" }, 409);
  }
  const pay = payClient(env);
  if (!pay) return json({ error: "waffo_not_connected" }, 503);
  try {
    const result = await pay.client.checkout.authenticated.create({
      storeId: env.WAFFO_STORE_ID,
      productId: waffoProductId(env, planId),
      buyerIdentity: user.email || user.google_sub,
      successUrl: new URL("/api/pay/return", request.url).toString(),
    });
    const url = result?.checkoutUrl ?? result?.url;
    if (!url) return json({ error: "waffo_not_connected" }, 503);
    return redirect(url);
  } catch {
    return json({ error: "waffo_not_connected" }, 503);
  }
}

// The store's products carry shipsite_tier_id metadata; without a mapped
// product (sales paused, nothing registered yet) no checkout can be built.
function waffoProductId(env, planId) {
  const map = env.WAFFO_PRODUCT_MAP ?? "";
  for (const entry of map.split(",")) {
    const [tier, product] = entry.split(":");
    if (tier === planId && product) return product;
  }
  return null;
}

async function payReturn(env, request) {
  if (await rateLimited(env, request, "pay-return", 30, 60)) return json({ error: "rate_limited" }, 429);
  const url = new URL(request.url);
  const orderId = url.searchParams.get("order");
  const order = orderId ? await env.DB.prepare(`SELECT id FROM pay_orders WHERE id = ?1`).bind(orderId).first() : null;
  if (!order) {
    if (isBrowser(request)) return redirect(new URL("/pricing/", request.url).toString());
    return json({ error: "invalid_return" }, 400);
  }
  return redirect(new URL("/pricing/?paid=1", request.url).toString());
}

// POST /api/pay/webhook — signature verified before anything is read or
// written; unsigned bodies get the contract's 400.
async function payWebhook(env, request) {
  const raw = await request.text();
  const production = env.SHIPSITE_ENVIRONMENT === "production";
  try {
    await verifyWebhook(raw, request.headers, { environment: production ? "prod" : "test", webhookPublicKey: env.WAFFO_WEBHOOK_PUBLIC_KEY || undefined });
  } catch {
    return json({ error: "bad_signature" }, 400);
  }
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return json({ error: "bad_signature" }, 400);
  }
  const type = String(event?.type ?? event?.event ?? "");
  const data = event?.data ?? event ?? {};
  const orderId = String(data.order_id ?? data.orderId ?? data.order?.id ?? data.id ?? "");
  if (!orderId) return json({ received: true });
  const status = /refund/i.test(type) ? "refunded" : /succeed|paid|complete/i.test(type) ? "succeeded" : "pending";
  const amount = Number(data.amount_usd ?? data.amount ?? 0);
  const planId = String(data.tier_id ?? data.plan_id ?? data.metadata?.shipsite_tier_id ?? "");
  const eventId = String(data.event_id ?? event.id ?? orderId);
  const existing = await env.DB.prepare(`SELECT id FROM pay_orders WHERE provider_event_id = ?1`).bind(eventId).first();
  if (existing) return json({ received: true });
  await env.DB.prepare(
    `INSERT INTO pay_orders (id, user_id, plan_id, status, amount_usd, provider_event_id, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
     ON CONFLICT (id) DO UPDATE SET status = excluded.status`
  ).bind(orderId, "", planId, status, Number.isFinite(amount) ? amount : 0, eventId, Date.now()).run();
  return json({ received: true });
}

// GET /api/pay/portal — signed-in buyers with a live order reach the
// provider's portal; a browser without one is sent to sign-in, a script gets
// the contract's 403. Never an error page.
async function payPortal(env, request) {
  if (isCrawler(request)) return json({ error: "not_available" }, 403);
  if (await rateLimited(env, request, "pay-portal", 10, 60)) return json({ error: "rate_limited" }, 429);
  const user = await currentUser(env, request);
  if (!user) {
    if (isBrowser(request)) return redirect(new URL("/api/auth/google/start", request.url).toString());
    return json({ error: "not_a_buyer" }, 403);
  }
  const tier = await tierFor(env, user.user_id);
  if (tier.price_usd <= 0) {
    if (isBrowser(request)) return redirect(new URL("/pricing/", request.url).toString());
    return json({ error: "not_a_buyer" }, 403);
  }
  const pay = payClient(env);
  if (!pay) return json({ error: "waffo_not_connected" }, 503);
  try {
    const link = await pay.client.auth.createCustomerPortalLink({
      storeId: env.WAFFO_STORE_ID,
      buyerIdentity: user.email || user.google_sub,
    });
    const url = link?.url ?? link?.portalUrl;
    if (!url) return json({ error: "waffo_not_connected" }, 503);
    return redirect(url);
  } catch {
    return json({ error: "waffo_not_connected" }, 503);
  }
}

// GET /api/pay/status — the platform's read of what this Worker would charge
// with, and which project's store it belongs to.
function payStatus(env) {
  const production = env.SHIPSITE_ENVIRONMENT === "production";
  const merchantId = production ? env.PAYMENT_MERCHANT_ID : env.PAYMENT_TEST_MERCHANT_ID;
  const privateKey = production ? env.PAYMENT_PRIVATE_KEY : env.PAYMENT_TEST_PRIVATE_KEY;
  return json({
    keysBound: Boolean(merchantId && privateKey),
    mode: production ? "live" : "test",
    project: env.SHIPSITE_PROJECT_ID ?? null,
    store: env.WAFFO_STORE_ID ?? null,
    products: {},
  });
}

// POST /api/_site/contact — stored in shipsite_contact_messages, rate limited
// to three messages per visitor per hour.
async function contact(env, request) {
  if (await rateLimited(env, request, "contact", 3, 3600)) return json({ error: "rate_limited" }, 429);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const email = typeof body?.email === "string" ? body.email.trim().slice(0, 200) : "";
  const message = typeof body?.message === "string" ? body.message.trim().slice(0, 4000) : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 1) {
    return json({ error: "bad_request" }, 400);
  }
  await env.DB.prepare(
    `INSERT INTO shipsite_contact_messages (id, email, message, created_at) VALUES (?1, ?2, ?3, ?4)`
  ).bind(crypto.randomUUID(), email, message, Date.now()).run();
  return json({ ok: true });
}

// POST /api/_site/events — the page kit's aggregate intake. Identifiers are
// dropped, not stored.
async function siteEvents(env, request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: true });
  }
  const name = String(body?.name ?? "").slice(0, 80);
  const path = String(body?.path ?? "").slice(0, 200);
  const props = body?.props && typeof body.props === "object" ? JSON.stringify(body.props).slice(0, 2000) : null;
  if (name) {
    try {
      await env.DB.prepare(`INSERT INTO shipsite_events (id, name, path, props, created_at) VALUES (?1, ?2, ?3, ?4, ?5)`)
        .bind(crypto.randomUUID(), name, path, props, Date.now()).run();
    } catch {
      /* measurement never breaks the page */
    }
  }
  return json({ ok: true });
}

// ---------------------------------------------------------------- router

export async function handleApiRequest(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (!path.startsWith("/api/")) return null;
  if (path === "/api/" ) return json({ error: "not_found" }, 404);
  let response;
  switch (`${request.method} ${path}`) {
    case "GET /api/auth/config": response = await authConfig(env, request); break;
    case "GET /api/auth/google/start": response = await authStart(env, request); break;
    case "GET /api/auth/google/callback": response = await authCallback(env, request); break;
    case "GET /api/auth/me": response = await authMe(env, request); break;
    case "POST /api/auth/logout": response = await authLogout(env, request); break;
    case "POST /api/generate/hd": response = await generateHd(env, request); break;
    case "GET /api/pay/plan": response = await payPlan(env, request); break;
    case "GET /api/pay/checkout": response = await payCheckout(env, request); break;
    case "GET /api/pay/return": response = await payReturn(env, request); break;
    case "POST /api/pay/webhook": response = await payWebhook(env, request); break;
    case "GET /api/pay/portal": response = await payPortal(env, request); break;
    case "GET /api/pay/status": response = payStatus(env); break;
    case "POST /api/_site/contact": response = await contact(env, request); break;
    case "POST /api/_site/events": response = await siteEvents(env, request); break;
    case "OPTIONS /api/_site/events":
    case "OPTIONS /api/_site/contact":
      response = new Response(null, { status: 204, headers: { Allow: "POST, OPTIONS" } });
      break;
    default:
      response = json({ error: "not_found" }, 404);
  }
  return response;
}
