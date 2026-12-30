// backend/api.mjs — the site's own Worker API: the backend contract's routes.
// The free tools run entirely in the visitor's browser and never call these;
// the routes exist for the contract: Google sign-in, the metered Replicate
// cloud-render lane (paid tiers), Waffo checkout/webhook/portal, the tier
// limits every caller may read, the contact form and the page kit's aggregate
// event intake. Missing keys degrade to the contract's not-connected states;
// nothing here ever regenerates worker.mjs — the Worker imports this module.

import { WaffoPancake, verifyWebhook } from "@waffo/pancake-ts";
import { recordTrialTask } from "./trial-task.mjs";

const SESSION_COOKIE = "afig_session";
const STATE_COOKIE = "afig_oauth_state";
const SESSION_MAX_AGE = 30 * 86400;
const MONTH_MS = 30 * 864e5;
const YEAR_MS = 365 * 864e5;

// The pricing contract's tier ids (content/pricing.json ctas). The contract
// has no intro offer: the page and the checkout both charge $9 for Pro's
// first month, so /api/pay/plan reports none.
const PLAN_NAMES = { free: "Free", pro: "Pro", "pro-annual": "Pro Yearly", studio: "Studio", "studio-annual": "Studio Yearly", "pack-50": "50 Renders Pack", "pack-200": "200 Renders Pack" };
const PLAN_ORDER = { free: 0, pro: 1, "pro-annual": 2, studio: 3, "studio-annual": 4, "pack-50": 5, "pack-200": 6 };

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

// Best-effort: a missing counter table or a D1 hiccup must never break the
// route it guards (checkout especially — a 500 there would strand the buyer).
async function rateLimited(env, request, route, limit, windowSeconds) {
  try {
    const visitor = await visitorId(request);
    const bucket = Math.floor(Date.now() / 1000 / windowSeconds);
    const count = await bumpCounter(env, visitor, "", route, `rl:${windowSeconds}:${bucket}`);
    return count > limit;
  } catch {
    return false;
  }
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

// The Worker's own funnel event ids: evs_ + 16 lowercase hex, never evt_
// (that prefix is the provider's) and never a raw UUID (contract format).
// order_id is a base64url sha256 of the provider checkout id — never the
// raw id. Written by the Worker only; the browser intake refuses the name.
const orderIdHash = async (id) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(id)));
  return btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

function funnelId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return "evs_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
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
    `SELECT plan_id, current_period_end, COALESCE(granted_at, created_at) AS started_at FROM pay_orders WHERE user_id = ?1 AND status = 'succeeded' ORDER BY started_at DESC LIMIT 1`
  ).bind(userId).first();
  if (order) {
    const plan = await env.DB.prepare(`SELECT * FROM pay_plans WHERE id = ?1`).bind(order.plan_id).first();
    if (plan) {
      // A subscription renewal refreshes current_period_end at each webhook,
      // so validity reads that first; a legacy row without it falls back to
      // the age of the grant (one billing period from when it was granted).
      const now = Date.now();
      const periodEnd = order.current_period_end;
      const valid = plan.period === "once" || plan.period === "none"
        ? true
        : periodEnd ? periodEnd > now
          : plan.period === "month" ? now - (order.started_at ?? 0) < MONTH_MS
            : plan.period === "year" && now - (order.started_at ?? 0) < YEAR_MS;
      if (valid) planId = plan.id;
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

// A client built for an explicit order mode, so the return route always
// verifies with the credentials the checkout actually charged under (a test
// order on the preview verifies with the test pair; a live order in
// production with the live pair — an environment the key is missing in
// answers null and the order stays ungranted).
function payClientForMode(env, mode) {
  const merchantId = mode === "live" ? env.PAYMENT_MERCHANT_ID : env.PAYMENT_TEST_MERCHANT_ID;
  const privateKey = mode === "live" ? env.PAYMENT_PRIVATE_KEY : env.PAYMENT_TEST_PRIVATE_KEY;
  if (!merchantId || !privateKey) return null;
  const environment = mode === "live" ? "prod" : "test";
  const client = new WaffoPancake({ merchantId, privateKey, environment });
  return { keys: { merchantId, privateKey, environment }, client };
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
  // Where a sign-in started from (a checkout that needed sign-in first) rides
  // in the state cookie as state|return-path; only same-origin paths are kept.
  const rawNext = new URL(request.url).searchParams.get("next") ?? "";
  const returnTo = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";
  const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  auth.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  auth.searchParams.set("redirect_uri", new URL("/api/auth/google/callback", request.url).toString());
  auth.searchParams.set("response_type", "code");
  auth.searchParams.set("scope", "openid email profile");
  auth.searchParams.set("state", state);
  auth.searchParams.set("prompt", "select_account");
  return redirect(auth.toString(), { "Set-Cookie": stateCookie(`${state}|${returnTo}`) });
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
  const stored = String(cookieValue(request, STATE_COOKIE) ?? "");
  const pipe = stored.indexOf("|");
  const storedState = pipe === -1 ? stored : stored.slice(0, pipe);
  const returnTo = pipe === -1 ? "/" : stored.slice(pipe + 1);
  if (!code || !state || storedState !== state) return fail();
  const safeNext = returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : "/";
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
  const landing = new URL(safeNext, request.url).toString();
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

// POST /api/render — the paid cloud HD lane the backend contract names:
// signed-in only, metered per account per month in usage_counters BEFORE any
// provider call, generated on the plan's provider (Replicate, SDXL-class open
// model) with the owner's key; the image bytes go straight back to the
// visitor as base64 and are never stored. While the owner has not connected
// the key the route answers the contract's 503 replicate_not_connected.
// Server-only final settlement for the measurement policy: one trial_task row
// per logical job in shipsite_events, written from verified server facts only.
// Never reachable from a browser (only this Worker's render settlement calls
// it; the browser intake refuses the trial_task name). A settlement failure
// never changes the render response. Unknown facts stay null: the provider's
// per-prediction USD cost is not returned, so cost is never inferred from a
// price; coveredFrom stays null until continuous complete measurement under
// this policy is attested for the account.
async function settleTrialTask(env, request, user, tier, job) {
  try {
    const production = env.SHIPSITE_ENVIRONMENT === "production" &&
      typeof env.SHIPSITE_PROJECT_ID === "string" && !!env.SHIPSITE_PROJECT_ID;
    if (!production) return;
    const excluded = String(env.TRIAL_TASK_EXCLUDE_EMAILS ?? "")
      .split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
    const email = String(user?.email ?? "").toLowerCase();
    if (email && excluded.includes(email)) return; // own use
    const pack = await env.DB.prepare(
      "SELECT 1 FROM pay_orders WHERE user_id = ?1 AND status = 'succeeded' AND plan_id LIKE 'pack-%' LIMIT 1")
      .bind(user.user_id).first();
    const access = (tier.price_usd > 0 || !!pack) ? "paid" : "free";
    let hit = 0;
    let allowance = null;
    if (access === "free") {
      const free = await env.DB.prepare(
        "SELECT cloud_generations_per_month FROM pay_plans WHERE id = 'free'").first();
      allowance = Number.isSafeInteger(free?.cloud_generations_per_month)
        ? free.cloud_generations_per_month : null;
      // hit marks 1 exactly once per account reaching the free limit per
      // 30-day period; the bump-counter route guard keeps it at one.
      if (job.hitReached && allowance !== null && allowance > 0) {
        hit = (await bumpCounter(env, "", user.user_id, "trial-hit", monthKey())) === 1 ? 1 : 0;
      }
    }
    await recordTrialTask(env.DB, {
      projectId: env.SHIPSITE_PROJECT_ID,
      jobId: job.jobId,
      completedAt: new Date().toISOString(),
      outcome: job.outcome,
      access,
      costMicros: null,
      screeningRequestId: job.screeningRequestId,
      allowance,
      hit,
      coveredFrom: null,
      production: true,
      realVisitor: !request.headers.get("x-shipsite-probe"),
      analyticsAllowed: true,
      probe: request.headers.get("x-shipsite-probe") ? 1 : undefined,
    });
  } catch {
    // measurement must never break the render route
  }
}

// Prompt Sift pre-generation screening (owner request): every non-empty
// prompt is checked against Waffo's content-safety scan before Replicate is
// called, and the returned requestId travels with the generation record so
// each render traces to its screening check. Fail closed: an unreachable,
// non-2xx or unreadable verdict blocks the render rather than skipping it.
async function screenPrompt(env, prompt) {
  const pay = payClient(env);
  if (!pay) return { verdict: "error", requestId: null };
  const read = (result) => ({
    action: typeof result?.action === "string" ? result.action : "",
    reasonCode: typeof result?.reasonCode === "string" ? result.reasonCode : "",
    requestId: typeof result?.requestId === "string" ? result.requestId.slice(0, 200) : null,
  });
  const scan = () => pay.client.contentSafety.scanPrompt({ prompt, locale: "en", semantic: "enforce" });
  try {
    let r = read(await scan());
    // review and service_degraded get exactly one retry, then the request is
    // refused; block is refused straight away; only action === "allow" passes.
    if (r.action !== "allow" && (r.action === "review" || r.reasonCode === "service_degraded")) {
      r = read(await scan());
    }
    if (r.action === "allow") return { verdict: "pass", requestId: r.requestId };
    return {
      verdict: r.action === "block" ? "block" : (r.reasonCode === "service_degraded" ? "service_degraded" : "review"),
      requestId: r.requestId,
    };
  } catch {
    return { verdict: "error", requestId: null };
  }
}

async function renderFace(env, request) {
  const user = await currentUser(env, request);
  if (!user)
    return json({ error: "sign_in_required", detail: "Sign in to use cloud HD renders.", next: "/pricing/" }, 401);
  let body = {};
  try {
    const text = await request.text();
    if (text) body = JSON.parse(text);
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  // Contract: 20 render calls per account per minute.
  const minute = Math.floor(Date.now() / 60000);
  if ((await bumpCounter(env, "", user.user_id, "render-rl", `rl:${minute}`)) > 20)
    return json({ error: "rate_limited" }, 429);
  const tier = await tierFor(env, user.user_id);
  // stableJobId: the client may carry one opaque logical-job id across
  // retries (dedupes the settlement row); otherwise the provider prediction
  // id, else a fresh id for this attempt. Never a personal datum.
  const clientJobId = typeof body?.jobId === "string" &&
    /^[A-Za-z0-9_.:-]{1,80}$/.test(body.jobId) ? body.jobId : "";
  const settle = (outcome, hitReached, providerId, screeningRequestId) =>
    settleTrialTask(env, request, user, tier, {
      jobId: clientJobId || providerId || crypto.randomUUID(),
      outcome,
      hitReached,
      screeningRequestId,
    });

  // The contract's short keys (sex, age, eth, eye, hair, emo) and the tool
  // client's richer attributes object are both accepted.
  const description = typeof body?.description === "string" ? body.description.trim().slice(0, 400) : "";
  const nested = body?.attributes && typeof body.attributes === "object" ? body.attributes : {};
  const pick = (shortKey, longKey) => {
    const short = typeof body?.[shortKey] === "string" ? body[shortKey].trim() : "";
    if (short) return short.slice(0, 40);
    const long = typeof nested?.[longKey] === "string" ? nested[longKey].trim() : "";
    return long ? long.slice(0, 40) : "";
  };
  const attrs = [
    pick("sex", "sex"),
    pick("age", "age_band"),
    pick("eth", "ethnicity"),
    pick("eye", "eye_color") ? `${pick("eye", "eye_color")} eyes` : "",
    pick("hair", "hair_color") ? `${pick("hair", "hair_color")} hair` : "",
    typeof nested?.hair_length === "string" && nested.hair_length.trim()
      ? `${nested.hair_length.trim().slice(0, 40)} hair` : "",
    pick("emo", "emotion") ? `${pick("emo", "emotion").replace(/^smile$/, "smiling")} expression` : "",
  ].filter(Boolean).join(", ");
  const size = Number(body?.size);
  const px = [512, 768, 1024].includes(size) ? size : 1024;
  const prompt = [description || attrs, attrs, "photorealistic portrait photograph of one person, head and shoulders, natural skin texture, soft studio lighting, looking at the camera"].filter(Boolean).join(", ");

  const limit = tier.cloud_generations_per_month ?? 0;
  const used = await monthUsage(env, user.user_id);
  if (limit <= 0 || used >= limit) {
    // The account reached its allowance here; settle the rejection so the
    // hit flag lands on the job that reached the limit.
    await settle("error", limit > 0 && used >= limit);
    return json({ error: "quota_exhausted", detail: "This month's HD allowance is used up.", next: "/pricing/" }, 402);
  }
  const afterMeter = await bumpCounter(env, "", user.user_id, "render", monthKey());
  const refundMeter = () =>
    env.DB.prepare(
      `UPDATE usage_counters SET count = MAX(0, count - 1)
       WHERE visitor_id = '' AND account_id = ?1 AND route = 'render' AND period = ?2`
    ).bind(user.user_id, monthKey()).run();

  // Pre-generation screening (Waffo Prompt Sift): runs before Replicate is
  // called; fails closed on any non-pass verdict or screening-endpoint failure.
  let screeningRequestId = null;
  if (prompt.trim()) {
    const screening = await screenPrompt(env, prompt);
    screeningRequestId = screening.requestId;
    if (screening.verdict !== "pass") {
      await refundMeter();
      await settle("error", false, undefined, screeningRequestId);
      return json({
        error: "content_blocked",
        detail: "This content doesn't meet our usage guidelines.",
      }, 400);
    }
  }

  if (!env.REPLICATE_API_TOKEN)
    return json({ error: "replicate_not_connected", detail: "Cloud HD renders are not connected yet." }, 503);
  try {
    // stability-ai/sdxl on Replicate no longer accepts model-level prediction
    // creation (404); create predictions against its latest pinned version.
    let verRes = await fetch("https://api.replicate.com/v1/models/stability-ai/sdxl", {
      headers: { Authorization: `Bearer ${env.REPLICATE_API_TOKEN}` },
    });
    const version = verRes.ok ? (await verRes.json())?.latest_version?.id : undefined;
    if (!version) {
      await refundMeter();
      await settle("error", false, undefined, screeningRequestId);
      return json({ error: "render_failed" }, 502);
    }
    let res;
    for (let attempt = 0; ; attempt++) {
      res = await fetch("https://api.replicate.com/v1/predictions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.REPLICATE_API_TOKEN}`,
          "Content-Type": "application/json",
          Prefer: "wait",
        },
        body: JSON.stringify({
          version,
          input: {
            prompt,
            negative_prompt: "cartoon, illustration, painting, drawing, multiple people, deformed, watermark, text",
            width: px,
            height: px,
            num_outputs: 1,
            num_inference_steps: 30,
            guidance_scale: 7,
            apply_watermark: false,
          },
        }),
      });
      // Replicate throttles heavily below $5 credit (429 + retry_after);
      // retry a bounded number of times instead of failing the render.
      if (res.status !== 429 || attempt >= 5) break;
      const wait = Math.min(Math.ceil(parseFloat(res.headers.get("retry-after") || "6") * 1000), 15000);
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
    if (!res.ok) {
      await refundMeter();
      await settle("error", false, undefined, screeningRequestId);
      return json({ error: "render_failed" }, 502);
    }
    let data = await res.json();
    // Prefer: wait holds the connection up to 60s; if the model is still
    // working, poll the same prediction a bounded number of times.
    for (let i = 0; i < 15 && data?.id && (data.status === "starting" || data.status === "processing"); i++) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      const poll = await fetch(`https://api.replicate.com/v1/predictions/${data.id}`, {
        headers: { Authorization: `Bearer ${env.REPLICATE_API_TOKEN}` },
      });
      if (!poll.ok) break;
      data = await poll.json();
    }
    if (data?.status !== "succeeded") {
      await refundMeter();
      await settle("error", false, typeof data?.id === "string" ? data.id : undefined, screeningRequestId);
      return json({ error: "render_failed" }, 502);
    }
    const out = Array.isArray(data.output) ? data.output[0] : data.output;
    if (typeof out !== "string" || !out.startsWith("https://")) {
      await refundMeter();
      await settle("error", false, typeof data?.id === "string" ? data.id : undefined, screeningRequestId);
      return json({ error: "render_failed" }, 502);
    }
    const img = await fetch(out);
    if (!img.ok) {
      await refundMeter();
      await settle("error", false, typeof data?.id === "string" ? data.id : undefined, screeningRequestId);
      return json({ error: "render_failed" }, 502);
    }
    const bytes = new Uint8Array(await img.arrayBuffer());
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    const b64 = btoa(binary);
    await settle("ok", afterMeter >= limit, typeof data.id === "string" ? data.id : undefined, screeningRequestId);
    return json({
      id: typeof data.id === "string" ? data.id : crypto.randomUUID(),
      status: "done",
      ...(isPng
        ? { png_base64: b64 }
        : { image_base64: b64, image_format: (img.headers.get("content-type") ?? "image/webp").split("/")[1] }),
      remaining: Math.max(0, limit - afterMeter),
    });
  } catch {
    await refundMeter();
    await settle("error", false, undefined, screeningRequestId);
    return json({ error: "render_failed" }, 502);
  }
}

// GET /api/pay/plan — the tier table any caller may read: what the Worker
// enforces, free tier included, plus the caller's own limits when signed in
// and the contract's intro offer with its clock-decided liveness.
async function payPlan(env, request) {
  if (await rateLimited(env, request, "pay-plan", 60, 60)) return json({ error: "rate_limited" }, 429);
  // The checkout return page polls this with the provider session id the
  // Worker stored at checkout time; it learns whether that exact order was
  // granted (contract: plan?session_id), never a plan from a bare success URL.
  const sessionId = new URL(request.url).searchParams.get("session_id");
  if (sessionId) {
    const row = await env.DB.prepare(`SELECT * FROM pay_orders WHERE provider_ref = ?1`).bind(sessionId.slice(0, 200)).first();
    if (!row) return json({ error: "not_found" }, 404);
    const status = row.status === "succeeded" ? "active" : row.status;
    return json({ status, plan: row.plan_id, paid: row.status === "succeeded" });
  }
  const rows = await env.DB.prepare(
    `SELECT id, price_usd, period, downloads_per_month, cloud_generations_per_month, hd_px
     FROM pay_plans ORDER BY CASE id WHEN 'free' THEN 0 WHEN 'pro' THEN 1 WHEN 'pro-annual' THEN 2
     WHEN 'studio' THEN 3 WHEN 'studio-annual' THEN 4 WHEN 'pack-50' THEN 5 WHEN 'pack-200' THEN 6 ELSE 7 END`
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
  return json({ tiers, plans, paid, plan, limits, used, offers: [] });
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
  try {
    // The visitor reached the checkout entry: measure every opening, before
    // any later gate (sign-in, payment availability) can stop the funnel.
    await env.DB.prepare(`INSERT INTO shipsite_events (id, name, path, props, created_at) VALUES (?1, ?2, ?3, ?4, ?5)`)
      .bind(funnelId(), "checkout_opened", "/api/pay/checkout",
        JSON.stringify({ plan_id: planId, provider: "waffo" }), Date.now()).run();
  } catch { /* measurement never breaks checkout */ }
  if (!plan || plan.price_usd <= 0) {
    try {
      // The opening ended back on pricing: this opening never reached a
      // checkout, and the funnel step needs its reason.
      await env.DB.prepare(`INSERT INTO shipsite_events (id, name, path, props, created_at) VALUES (?1, ?2, ?3, ?4, ?5)`)
        .bind(funnelId(), "checkout_unavailable", "/api/pay/checkout",
          JSON.stringify({ plan_id: planId, reason: "invalid_plan", provider: "waffo" }), Date.now()).run();
    } catch { /* measurement never breaks checkout */ }
    if (isBrowser(request)) return redirect(new URL(`/pricing/?checkout=unavailable&plan=${encodeURIComponent(planId)}`, request.url).toString());
    return json({ error: "invalid_plan" }, 400);
  }
  const user = await currentUser(env, request);
  if (!user) {
    try {
      // Opening the checkout asked for sign-in: measure it so the funnel step
      // is complete even when the handshake takes the visitor away.
      await env.DB.prepare(`INSERT INTO shipsite_events (id, name, path, props, created_at) VALUES (?1, ?2, ?3, ?4, ?5)`)
        .bind(funnelId(), "checkout_signin_required", "/api/pay/checkout",
          JSON.stringify({ plan_id: planId, provider: "waffo" }), Date.now()).run();
    } catch { /* measurement never breaks checkout */ }
    if (isBrowser(request)) {
      // Sign-in first, then straight back to this checkout: the handshake
      // carries the return address (contract: sign_in_required_first).
      const start = new URL("/api/auth/google/start", request.url);
      start.searchParams.set("next", request.url);
      return redirect(start.toString());
    }
    return json({ error: "sign_in_required_first" }, 409);
  }
  const pay = payClient(env);
  if (!pay) {
    try {
      // Sales paused or keys not bound: this opening ended on pricing.
      await env.DB.prepare(`INSERT INTO shipsite_events (id, name, path, props, created_at) VALUES (?1, ?2, ?3, ?4, ?5)`)
        .bind(funnelId(), "checkout_unavailable", "/api/pay/checkout",
          JSON.stringify({ plan_id: planId, reason: "payment_not_connected", provider: "waffo" }), Date.now()).run();
    } catch { /* measurement never breaks checkout */ }
    if (isBrowser(request)) return redirect(new URL(`/pricing/?checkout=unavailable&plan=${encodeURIComponent(planId)}`, request.url).toString());
    return json({ error: "waffo_not_connected" }, 503);
  }
  const productId = waffoProductId(env, planId);
  if (!productId) {
    // No store product mapped for this tier (contract: a buyer never meets a
    // raw error or a crash at this point): send the browser back to pricing
    // with the notice flag, answer scripts plainly.
    try {
      // No product mapping: this opening ended on pricing.
      await env.DB.prepare(`INSERT INTO shipsite_events (id, name, path, props, created_at) VALUES (?1, ?2, ?3, ?4, ?5)`)
        .bind(funnelId(), "checkout_unavailable", "/api/pay/checkout",
          JSON.stringify({ plan_id: planId, reason: "no_product_mapped", provider: "waffo" }), Date.now()).run();
    } catch { /* measurement never breaks checkout */ }
    if (isBrowser(request)) return redirect(new URL(`/pricing/?checkout=unavailable&plan=${encodeURIComponent(planId)}`, request.url).toString());
    return json({ error: "waffo_not_connected" }, 503);
  }
  // Plain, short funnelling tags only: each is length-capped and reduced to a
  // safe charset before it is stored or sent anywhere.
  const clean = (name, max) => (url.searchParams.get(name) ?? "").slice(0, max).replace(/[^A-Za-z0-9_.:-]/g, "") || null;
  const ref = clean("sfr", 40);
  const offer = clean("offer", 40);
  const variant = clean("variant", 30);
  const moment = clean("moment", 30);
  // The page the checkout was opened from, so the return can send the buyer
  // back there instead of to a fixed page.
  const page = (() => {
    const param = clean("page", 200);
    if (param && param.startsWith("/") && !param.startsWith("//")) return param;
    const referer = request.headers.get("referer");
    if (referer) {
      try {
        const r = new URL(referer);
        if (r.origin === url.origin && r.pathname.startsWith("/")) return r.pathname.slice(0, 200);
      } catch { /* fall through to null */ }
    }
    return null;
  })();
  const production = env.SHIPSITE_ENVIRONMENT === "production";
  const mode = production ? "live" : "test";
  // The opaque order row is written before the redirect and binds the buyer,
  // project, store, tier, period and the approved amount. The return route and
  // the webhook can only ever grant exactly this row (contract: persist first).
  const orderId = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO pay_orders (id, user_id, plan_id, status, amount_usd, currency, store, mode, period, provider_ref, metadata, created_at)
     VALUES (?1, ?2, ?3, 'pending', ?4, 'USD', ?5, ?6, ?7, NULL, ?8, ?9)`
  ).bind(orderId, user.user_id, planId, plan.price_usd, env.WAFFO_STORE_ID ?? null, mode, plan.period ?? null,
    JSON.stringify({ project: env.SHIPSITE_PROJECT_ID ?? null, tier: planId, ref, offer, variant, moment, page }),
    Date.now()).run();
  try {
    const session = await pay.client.checkout.createSession({
      productId,
      currency: "USD",
      buyerEmail: user.email || undefined,
      successUrl: new URL(`/api/pay/return?order=${orderId}`, request.url).toString(),
      orderMerchantExternalId: orderId,
      metadata: {
        shipsite_project_id: env.SHIPSITE_PROJECT_ID ?? "",
        shipsite_tier_id: planId,
        shipsite_plan: planId,
        ...(ref ? { shipsite_ref: ref } : {}),
        ...(offer ? { shipsite_offer: offer } : {}),
        ...(variant ? { shipsite_variant: variant } : {}),
        ...(moment ? { shipsite_moment: moment } : {}),
      },
    });
    const checkoutUrl = session?.checkoutUrl ?? session?.url;
    if (!checkoutUrl) throw new Error("no_checkout_url");
    if (session?.sessionId) {
      await env.DB.prepare(`UPDATE pay_orders SET provider_ref = ?2 WHERE id = ?1`)
        .bind(orderId, String(session.sessionId).slice(0, 200)).run();
    }
    try {
      // order_id is a base64url sha256 of the provider checkout id — never the
      // raw id. Written by the Worker only; the browser intake refuses the name.
      const hash = await orderIdHash(session?.sessionId ?? orderId);
      // A probe request is Shipsite's own check: marked so the funnel never
      // counts it. Live rows also carry the Worker version that made them.
      const probe = request.headers.get("x-shipsite-probe") ? 1 : undefined;
      const siteVersion = mode === "live" && env.CF_VERSION_METADATA?.id ? String(env.CF_VERSION_METADATA.id) : undefined;
      await env.DB.prepare(`INSERT INTO shipsite_events (id, name, path, props, created_at) VALUES (?1, ?2, ?3, ?4, ?5)`)
        .bind(funnelId(), "checkout_started", "/api/pay/checkout",
          JSON.stringify({ plan_id: planId, offer_id: offer, variant, moment, ref, order_id: hash, provider: "waffo", mode,
            ...(probe ? { probe } : {}), ...(siteVersion ? { site_version_id: siteVersion } : {}) }),
          Date.now()).run();
    } catch { /* measurement never breaks checkout */ }
    return redirect(checkoutUrl);
  } catch (err) {
    try {
      await env.DB.prepare(`UPDATE pay_orders SET status = 'failed' WHERE id = ?1 AND status = 'pending'`).bind(orderId).run();
      // One checkout_error instead of checkout_started, with the contract's
      // short reason code only — never the error's text or the provider's
      // answer. Probes are marked so the funnel never counts them.
      const reason = err && (err.name === "TimeoutError" || /timeout|network|fetch failed/i.test(String(err.message ?? "")))
        ? "timeout_or_network" : "other";
      await env.DB.prepare(`INSERT INTO shipsite_events (id, name, path, props, created_at) VALUES (?1, ?2, ?3, ?4, ?5)`)
        .bind(funnelId(), "checkout_error", "/api/pay/checkout",
          JSON.stringify({ reason, plan_id: planId, provider: "waffo", mode, ...(mode === "test" ? { test: true } : {}),
            ...(request.headers.get("x-shipsite-probe") ? { probe: 1 } : {}) }), Date.now()).run();
    } catch { /* ignore */ }
    // A browser that followed the checkout link must land back on pricing with
    // a plain notice, never on a raw JSON error page. Scripts keep the 503.
    if (isBrowser(request)) return redirect(new URL(`/pricing/?checkout=unavailable&plan=${encodeURIComponent(planId)}`, request.url).toString());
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

// The same map as an object: the product ids checkout would charge with, for
// /api/pay/status to report (owner-accounts: products).
function waffoProductMap(env) {
  const out = {};
  const map = env.WAFFO_PRODUCT_MAP ?? "";
  for (const entry of map.split(",")) {
    const [tier, product] = entry.split(":");
    if (tier && product) out[tier] = product;
  }
  return out;
}

async function payReturn(env, request) {
  if (await rateLimited(env, request, "pay-return", 30, 60)) return json({ error: "rate_limited" }, 429);
  const url = new URL(request.url);
  const orderId = url.searchParams.get("order");
  const order = orderId ? await env.DB.prepare(`SELECT * FROM pay_orders WHERE id = ?1`).bind(orderId).first() : null;
  if (!order) {
    if (isBrowser(request)) return redirect(new URL("/pricing/", request.url).toString());
    return json({ error: "invalid_return" }, 400);
  }
  // The browser is back from the hosted checkout. Verify the payment
  // server-side with the provider credentials this order's mode charged
  // under, then grant through the same atomic, idempotent grant the signed
  // webhook uses. A payment that is not settled yet, or whose amount or
  // currency does not match the approved order, stays ungranted (contract:
  // leave pending, refunded, mismatched or unverifiable orders ungranted).
  let landing = "/pricing/";
  try {
    const meta = order.metadata ? JSON.parse(order.metadata) : {};
    if (typeof meta.page === "string" && meta.page.startsWith("/") && !meta.page.startsWith("//")) landing = meta.page;
  } catch { /* keep the pricing page */ }
  let settled = order.status === "succeeded";
  if (!settled && order.status === "pending") {
    try {
      const pay = payClientForMode(env, order.mode === "live" ? "live" : "test");
      if (pay) {
        const found = await pay.client.graphql.query({
          query: `query ($ref: String!) {
            payments(filter: { orderMerchantExternalId: { eq: $ref } }) {
              id orderId status orderMerchantExternalId
              snapshotAmountDetails { currency subtotal taxAmount total }
            }
          }`,
          variables: { ref: order.id },
        });
        const list = Array.isArray(found?.payments) ? found.payments : [];
        const payment = list.find((entry) => entry?.orderMerchantExternalId === order.id) ?? list[0];
        const status = String(payment?.status ?? "");
        if (status === "succeeded") {
          const details = payment.snapshotAmountDetails ?? {};
          const total = Number(details.total);
          const matches = (details.currency ?? "USD") === "USD"
            && Number.isFinite(total) && Math.abs(total - Number(order.amount_usd)) <= 0.011;
          if (matches) {
            const grant = await grantPurchase(env, {
              orderId: order.id,
              status: "succeeded",
              userId: order.user_id,
              planId: order.plan_id,
              providerOrderId: payment.orderId || order.provider_order_id,
              store: order.store,
              mode: order.mode,
              amountUsd: total,
              source: "return",
            });
            settled = grant.granted || grant.reason === "already_granted";
          } else {
            await env.DB.prepare(`UPDATE pay_orders SET status = 'mismatched' WHERE id = ?1 AND status = 'pending'`)
              .bind(order.id).run();
          }
        } else if (/failed|canceled|cancelled/i.test(status)) {
          await env.DB.prepare(`UPDATE pay_orders SET status = 'failed' WHERE id = ?1 AND status = 'pending'`)
            .bind(order.id).run();
        }
      }
    } catch {
      // Unverifiable here: the row stays pending; the signed webhook or a
      // later return settles it, and the page polls plan?session_id.
    }
  }
  const dest = new URL(landing, request.url);
  dest.searchParams.set("paid", settled ? "1" : "0");
  if (order.provider_ref) dest.searchParams.set("session_id", order.provider_ref);
  if (isBrowser(request)) return redirect(dest.toString());
  return json({ paid: settled, plan: order.plan_id });
}

// One atomic, idempotent grant keyed by store + mode + provider order: the
// return route and the signed webhook both call it, and whichever runs second
// finds the row already succeeded and grants nothing twice. The funnel's
// purchase and checkout_completed events are written here, with the tier and
// the amount the provider reported (never a client-reported number).
async function grantPurchase(env, grant) {
  const now = Date.now();
  const row = await env.DB.prepare(`SELECT * FROM pay_orders WHERE id = ?1`).bind(grant.orderId).first();
  if (!row) return { granted: false, reason: "no_order" };
  if (row.status === "succeeded") return { granted: false, reason: "already_granted" };
  const amountUsd = Number.isFinite(grant.amountUsd) ? grant.amountUsd : row.amount_usd;
  let planPeriod = grant.period ?? row.period ?? null;
  try {
    const plan = await env.DB.prepare(`SELECT period FROM pay_plans WHERE id = ?1`)
      .bind(grant.planId ?? row.plan_id).first();
    planPeriod = grant.period ?? row.period ?? plan?.period ?? null;
  } catch { /* plan lookup is best-effort */ }
  const periodEnd = planPeriod === "month" ? now + MONTH_MS : planPeriod === "year" ? now + YEAR_MS : null;
  const outcome = await env.DB.prepare(
    `UPDATE pay_orders
        SET status = ?2, user_id = ?3, plan_id = ?4, provider_order_id = ?5,
            store = ?6, mode = ?7, period = ?8, amount_usd = ?9, granted_at = ?10,
            current_period_end = ?11
      WHERE id = ?1 AND status != 'succeeded'`
  ).bind(grant.orderId, grant.status ?? "succeeded", grant.userId, grant.planId,
    grant.providerOrderId ?? row.provider_order_id ?? null,
    grant.store ?? row.store ?? null, grant.mode ?? row.mode ?? null,
    planPeriod, amountUsd, now, periodEnd).run();
  if (!outcome.meta.changes) return { granted: false, reason: "already_granted" };
  try {
    await env.DB.prepare(`INSERT INTO shipsite_events (id, name, path, props, created_at) VALUES (?1, ?2, ?3, ?4, ?5)`)
      .bind(funnelId(), "purchase", "/api/pay",
        JSON.stringify({ tier: row.plan_id, amount_usd: amountUsd, provider: "waffo", source: grant.source ?? "webhook", mode: grant.mode ?? row.mode ?? null }),
        now).run();
    await env.DB.prepare(`INSERT INTO shipsite_events (id, name, path, props, created_at) VALUES (?1, ?2, ?3, ?4, ?5)`)
      .bind(funnelId(), "checkout_completed", "/api/pay",
        JSON.stringify({ plan: row.plan_id, amount_usd: amountUsd, test: (grant.mode ?? row.mode) === "test" }),
        now).run();
  } catch { /* measurement never breaks the grant */ }
  return { granted: true };
}

// POST /api/pay/webhook — the signature is verified before anything is read
// or written; unsigned bodies get the contract's 400. Delivery dedupe is on
// the provider's eventType+eventId; the entitlement change itself goes through
// the shared grantPurchase, so a webhook that repeats or races the return
// grants nothing twice. No row is ever created here with a blank user.
async function payWebhook(env, request) {
  const raw = await request.text();
  const production = env.SHIPSITE_ENVIRONMENT === "production";
  let event;
  try {
    const webhookKey = production ? env.WAFFO_WEBHOOK_PROD_PUBLIC_KEY : env.WAFFO_WEBHOOK_TEST_PUBLIC_KEY;
    event = verifyWebhook(raw, request.headers.get("x-waffo-signature"), {
      environment: production ? "prod" : "test",
      ...(webhookKey ? { publicKey: webhookKey } : {}),
    });
  } catch {
    return json({ error: "bad_signature" }, 400);
  }
  if (event?.storeId && env.WAFFO_STORE_ID && String(event.storeId) !== env.WAFFO_STORE_ID) {
    return json({ error: "wrong_store" }, 400);
  }
  const type = String(event?.eventType ?? event?.type ?? "");
  const data = (event?.data ?? {});
  const eventId = String(event?.eventId ?? event?.id ?? "");
  if (!type || !eventId) return json({ received: true });
  // A second delivery of an applied event is acknowledged, never applied again.
  try {
    await env.DB.prepare(`INSERT INTO pay_webhook_events (id, event_type, seen_at) VALUES (?1, ?2, ?3)`)
      .bind(`${type}|${eventId}`, type, Date.now()).run();
  } catch {
    return json({ received: true });
  }
  // Which local order this event belongs to: our opaque order id rides in the
  // checkout's merchantExternalId (Waffo inherits it onto the order); the
  // provider's own order id and the shipsite metadata are the other keys.
  const dataOrderId = String(data.orderId ?? data.order?.id ?? "");
  const merchantKey = String(data.orderMerchantExternalId ?? data.order?.merchantExternalId ?? "");
  const meta = (data.orderMetadata ?? data.metadata ?? {});
  let row = null;
  if (merchantKey) row = await env.DB.prepare(`SELECT * FROM pay_orders WHERE id = ?1`).bind(merchantKey).first();
  if (!row && dataOrderId) {
    row = await env.DB.prepare(`SELECT * FROM pay_orders WHERE provider_order_id = ?1`).bind(dataOrderId).first();
  }
  if (!row && meta?.shipsite_order_id) {
    row = await env.DB.prepare(`SELECT * FROM pay_orders WHERE id = ?1`).bind(String(meta.shipsite_order_id)).first();
  }
  if (!row) return json({ received: true });
  if (/refund/i.test(type)) {
    // A refund ends the entitlement now; tierFor falls back to the free tier.
    // The funnel records the refund with the tier and amount actually paid.
    const refundOutcome = await env.DB.prepare(
      `UPDATE pay_orders SET status = 'refunded', current_period_end = NULL WHERE id = ?1 AND status = 'succeeded'`)
      .bind(row.id).run();
    if (refundOutcome.meta.changes) {
      try {
        await env.DB.prepare(`INSERT INTO shipsite_events (id, name, path, props, created_at) VALUES (?1, ?2, ?3, ?4, ?5)`)
          .bind(funnelId(), "refund", "/api/pay/webhook",
            JSON.stringify({ tier: row.plan_id, amount_usd: row.amount_usd ?? null, provider: "waffo",
              order_id: await orderIdHash(row.provider_order_id ?? row.id),
              mode: row.mode ?? (production ? "live" : "test") }),
            Date.now()).run();
      } catch { /* measurement never breaks the refund */ }
    }
    return json({ received: true });
  }
  const status = /cancel/i.test(type) ? "canceled"
    : /complete|paid|succeed|activated/i.test(type) ? "succeeded" : "pending";
  if (status === "pending") return json({ received: true });
  if (row.status === "succeeded" && status === "succeeded") {
    // A renewal lands on an already-succeeded order: extend the entitlement by
    // one billing period from the later of now and the current period end, and
    // record it in the funnel. No second grant is made.
    let step = MONTH_MS;
    try {
      const plan = await env.DB.prepare(`SELECT period FROM pay_plans WHERE id = ?1`).bind(row.plan_id).first();
      if (plan?.period === "year") step = YEAR_MS;
      else if (plan?.period === "once" || plan?.period === "none") step = null;
    } catch { /* default to one month */ }
    if (step !== null) {
      const base = Math.max(Number(row.current_period_end) || Date.now(), Date.now());
      await env.DB.prepare(`UPDATE pay_orders SET current_period_end = ?2 WHERE id = ?1`)
        .bind(row.id, base + step).run();
      try {
        const rawAmount = data.chargedAmount ?? data.listPrice ?? data.amount;
        const amountNum = typeof rawAmount === "object" && rawAmount !== null ? Number(rawAmount.amount) : Number(rawAmount);
        await env.DB.prepare(`INSERT INTO shipsite_events (id, name, path, props, created_at) VALUES (?1, ?2, ?3, ?4, ?5)`)
          .bind(funnelId(), "renewal", "/api/pay/webhook",
            JSON.stringify({ tier: row.plan_id, amount_usd: Number.isFinite(amountNum) && amountNum > 0 ? amountNum : row.amount_usd ?? null,
              provider: "waffo", order_id: await orderIdHash(row.provider_order_id ?? row.id),
              mode: production ? "live" : "test" }),
            Date.now()).run();
      } catch { /* measurement never breaks the renewal */ }
    }
    return json({ received: true });
  }
  const rawAmount = data.chargedAmount ?? data.listPrice ?? data.amount;
  const amountNum = typeof rawAmount === "object" && rawAmount !== null ? Number(rawAmount.amount) : Number(rawAmount);
  await grantPurchase(env, {
    orderId: row.id,
    status,
    userId: row.user_id,
    planId: meta?.shipsite_tier_id ? String(meta.shipsite_tier_id) : row.plan_id,
    providerOrderId: dataOrderId || row.provider_order_id,
    store: event.storeId ?? row.store,
    mode: production ? "live" : "test",
    amountUsd: Number.isFinite(amountNum) && amountNum > 0 ? amountNum : undefined,
    source: "webhook",
  });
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
  if (!pay) {
    if (isBrowser(request)) return redirect(new URL("/pricing/?checkout=unavailable", request.url).toString());
    return json({ error: "waffo_not_connected" }, 503);
  }
  try {
    const link = await pay.client.auth.createCustomerPortalLink({
      storeId: env.WAFFO_STORE_ID,
      buyerIdentity: user.email || user.google_sub,
    });
    const url = link?.url ?? link?.portalUrl;
    if (!url) {
      if (isBrowser(request)) return redirect(new URL("/pricing/?checkout=unavailable", request.url).toString());
      return json({ error: "waffo_not_connected" }, 503);
    }
    return redirect(url);
  } catch {
    if (isBrowser(request)) return redirect(new URL("/pricing/?checkout=unavailable", request.url).toString());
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
    products: waffoProductMap(env),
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
  const topic = typeof body?.topic === "string" ? body.topic.trim() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 1) {
    return json({ error: "bad_request" }, 400);
  }
  if (!["face", "option", "billing", "privacy"].includes(topic)) {
    return json({ error: "bad_request" }, 400);
  }
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 200) : "";
  const id = "msg_" + Array.from(crypto.getRandomValues(new Uint8Array(8))).map((b) => b.toString(16).padStart(2, "0")).join("");
  const path = String(body?.path ?? new URL(request.url).pathname).slice(0, 200);
  const payload = JSON.stringify({ name, email, message }).slice(0, 4000);
  await env.DB.prepare(
    `INSERT INTO shipsite_contact_messages (id, email, message, created_at, path, payload) VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
  ).bind(id, email, `[${topic}] ${message}`.slice(0, 4000), Date.now(), path, payload).run();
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
  // The funnel's money events are written by this Worker's own code only;
  // the browser intake refuses those names outright.
  if (["purchase", "refund", "paid_task", "trial_task", "checkout_started", "checkout_completed", "checkout_error"].includes(name)) {
    return json({ error: "worker_only_event" }, 400);
  }
  const path = String(body?.path ?? "").slice(0, 200);
  const props = body?.props && typeof body.props === "object" ? JSON.stringify(body.props).slice(0, 2000) : null;
  if (name) {
    try {
      const id = "evt_" + Array.from(crypto.getRandomValues(new Uint8Array(8))).map((b) => b.toString(16).padStart(2, "0")).join("");
      const sid = String(body?.sid ?? "").slice(0, 64) || null;
      const occurredAt = typeof body?.occurred_at === "number" ? Math.min(Math.max(body.occurred_at, 0), Date.now()) : Date.now();
      await env.DB.prepare(`INSERT INTO shipsite_events (id, name, path, props, created_at, occurred_at, sid) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`)
        .bind(id, name, path, props, Date.now(), occurredAt, sid).run();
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
    case "POST /api/render": response = await renderFace(env, request); break;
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
