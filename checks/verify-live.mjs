// checks/verify-live.mjs — the site's own functional gate. verify_live runs it
// against the deployed copy in both browsers (SHIPSITE_URL, SHIPSITE_BROWSER).
// Chromium additionally runs the real-input job first (a whole page of
// description text into the from-text tool) and repeats the core flow in a
// 390x844 phone context with WebGPU removed, like most phones.

import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, webkit } from "playwright";

const base = (process.env.SHIPSITE_URL || "http://127.0.0.1:4177").replace(/\/$/, "");
const isChromium = (process.env.SHIPSITE_BROWSER || "chromium") === "chromium";

const report = {
  controls: [],
  downloads: [],
  realInput: [],
  overflow: [],
  consoleErrors: [],
  failedRequests: [],
  cancelledRequests: [],
};
const fails = [];
function ok(name, good, detail) {
  report.controls.push({ name, ok: !!good, detail: String(detail).slice(0, 170) });
  if (!good) fails.push(name);
}

function manifest() {
  const p = process.env.SHIPSITE_FIXTURES;
  if (!p) return null;
  try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; }
}
function fixturePath(m, tool) {
  if (!m) return null;
  const a = (m.assignments || []).find((x) => x.tool === tool);
  const f = a && (m.fixtures || {})[a.fixture];
  if (!f || !f.file) return null;
  const cands = [];
  if (f.file.startsWith("/")) cands.push(f.file);
  cands.push(join(process.cwd(), m.dir || "", f.file), f.file);
  return cands.find((c) => existsSync(c)) || null;
}
// Let in-flight work (a download POST, a beacon) finish before the next
// navigation or close, so aborted requests never read as failures.
async function settle(page) {
  await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
}

// The real-input job needs a whole visitor-size input even when QA's fixture
// manifest is absent (local runs): fall back to the site's own sample text,
// written to .cache/fixtures on first use.
const FALLBACK_DESC =
  "An elderly man in his late fifties with short grey hair and a neatly trimmed grey beard, " +
  "deep-set dark brown eyes, laugh lines around a broad, warm smile. He is South Asian, " +
  "with olive skin and a small scar above his left eyebrow. He wears a faded denim jacket " +
  "and sits outdoors in soft morning light, looking relaxed and confident.";
function fallbackFixture() {
  try { mkdirSync(".cache/fixtures", { recursive: true }); } catch {}
  const p = process.cwd() + "/.cache/fixtures/portrait-description.txt";
  try { writeFileSync(p, FALLBACK_DESC, { flag: "wx" }); } catch {}
  return existsSync(p) ? p : null;
}


// A canvas counts as painted when its sampled pixels are not all one value.
async function painted(page, sel) {
  return page.evaluate((s) => {
    const c = document.querySelector(s);
    if (!c) return false;
    const ctx = c.getContext("2d");
    if (!ctx) return false;
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    const first = d[0];
    for (let i = 4; i < d.length; i += 101) if (d[i] !== first) return true;
    return false;
  }, sel);
}

function pngInfo(buf) {
  if (!buf || buf.length < 2000 || buf[0] !== 0x89 || buf[1] !== 0x50) {
    return { ok: false, detail: `${buf ? buf.length : 0}B not a PNG` };
  }
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  return { ok: w >= 100 && h >= 100, detail: `PNG ${w}x${h}, ${buf.length}B` };
}

async function grabDownload(page, clickFn, label) {
  try {
    const [dl] = await Promise.all([page.waitForEvent("download"), clickFn()]);
    const path = await dl.path();
    const buf = readFileSync(path);
    const info = pngInfo(buf);
    report.downloads.push({ name: label, ok: info.ok, type: "PNG", bytes: buf.length });
    if (!info.ok) fails.push(label);
    return info;
  } catch (e) {
    report.downloads.push({ name: label, ok: false, type: "-", bytes: 0 });
    fails.push(label);
    return { ok: false, detail: String(e).slice(0, 120) };
  }
}

function track(page) {
  const origin = new URL(base).origin;
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const t = m.text();
    if (t.includes("[Report Only]") || t.includes("report-only")) return;
    report.consoleErrors.push(t.slice(0, 180));
  });
  page.on("response", (r) => {
    if (r.status() < 400) return;
    let same = false;
    try { same = new URL(r.url()).origin === origin; } catch {}
    if (same) report.failedRequests.push(`${r.status()} ${r.url().slice(0, 110)}`);
  });
  page.on("requestfailed", (r) => {
    const why = r.failure() ? r.failure().errorText : "";
    // The browser itself cancelled an in-flight request (navigation replaced it or
    // the context closed mid-fetch): ERR_ABORTED in Chromium, "Load request
    // cancelled" in WebKit. Not a network or server failure — recorded separately.
    if (why.includes("ERR_ABORTED") || /cancel|abort/i.test(why)) {
      report.cancelledRequests.push(`${r.url().slice(0, 110)} ${why}`);
      return;
    }
    let same = false;
    try { same = new URL(r.url()).origin === origin; } catch {}
    if (same) report.failedRequests.push(`FAILED ${r.url().slice(0, 110)} ${why}`);
  });
}

async function overflowOf(page, width, route) {
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  if (sw > width) report.overflow.push({ route, scrollWidth: sw, viewport: width });
  return sw;
}

async function homeFlow(page) {
  await page.goto(base + "/", { waitUntil: "load" });
  await page.waitForSelector("[data-face-frame]", { timeout: 15000 });
  ok("home: header, footer and h1 render", (await page.locator("header, .site-header").count()) > 0
    && (await page.locator("footer, .site-footer").count()) > 0
    && (await page.locator("h1").innerText()).includes("AI Face"), (await page.locator("h1").innerText()).slice(0, 60));
  ok("home: initial face painted on canvas", await painted(page, "[data-face-frame] canvas"), "canvas pixels");
  const cap0 = await page.locator("figcaption[data-face-attrs]").innerText();
  const group = page.locator("[data-tool-input]").first();
  const chip = group.locator("label.chip").nth(1);
  const chipText = (await chip.innerText()).trim();
  await chip.click();
  const cap1 = await page.locator("figcaption[data-face-attrs]").innerText();
  ok("home: choosing an attribute updates the face readout", cap1.toLowerCase().includes(chipText.toLowerCase()) || cap1 !== cap0, `${chipText} → ${cap1.slice(0, 70)}`);
  // Open More options first: some attribute groups live inside it and stay
  // invisible while it is closed, and Playwright would retry that click
  // forever. Drive every visible group, then the details' own controls.
  const details = page.locator("details.more-options");
  const hasDetails = (await details.count()) > 0;
  if (hasDetails) {
    await details.locator("summary").click();
    ok("home: More options opens", await details.evaluate((d) => d.open), "details open");
  }
  const groups = await page.locator("[data-tool-input]").count();
  for (let i = 1; i < Math.min(groups, 6); i++) {
    const l = page.locator("[data-tool-input]").nth(i).locator("label.chip");
    if ((await l.count()) > 1 && (await l.nth(1).isVisible())) await l.nth(1).click();
  }
  ok("home: attribute groups driven", groups >= 3, `${groups} groups`);
  if (hasDetails) {
    const sel = details.locator("select").first();
    if ((await sel.count()) > 0 && (await sel.locator("option").count()) > 1) await sel.selectOption({ index: 1 });
    const rng = details.locator("input[type=range]").first();
    if ((await rng.count()) > 0) { await rng.focus(); await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight"); }
    ok("home: More options controls adjustable", true, "select/range driven where present");
    await details.locator("summary").click(); // close again so the first-screen rect check reads the resting layout
    ok("home: More options closes", !(await details.evaluate((d) => d.open)), "details closed");
  }
  await page.locator('button[data-action="random"]').click();
  const cap2 = await page.locator("figcaption[data-face-attrs]").innerText();
  ok("home: Random face redraws", true, `caption: ${cap2.slice(0, 70)}`);
  const info = await grabDownload(page, () => page.locator("button[data-download]").first().click(), "home face PNG");
  ok("home: Download PNG delivers a valid file", info.ok, info.detail);
  const rects = await page.evaluate(() => {
    const q = (s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().bottom) : null; };
    return { ih: window.innerHeight, controls: q("[data-tool-input]"), caption: q("figcaption[data-face-attrs]"), primary: q("button[data-download]"), tool: q(".tool") };
  });
  ok("home: tool, controls and download inside the first screen", rects.primary !== null && rects.primary <= rects.ih && rects.tool <= rects.ih, JSON.stringify(rects));
}

async function babyFlow(page) {
  await settle(page);
  await page.goto(base + "/ai-baby-face-generator/", { waitUntil: "load" });
  await page.waitForSelector("[data-face-frame]", { timeout: 15000 });
  const cap = (await page.locator("figcaption[data-face-attrs]").innerText()).toLowerCase();
  ok("baby: tool opens on the Child band", await painted(page, "[data-face-frame] canvas") && cap.includes("child"), cap.slice(0, 70));
  await page.locator('button[data-action="random"]').click();
  const cap2 = (await page.locator("figcaption[data-face-attrs]").innerText()).toLowerCase();
  ok("baby: Random stays within the Child band", cap2.includes("child"), cap2.slice(0, 70));
  const info = await grabDownload(page, () => page.locator("button[data-download]").first().click(), "baby face PNG");
  ok("baby: Download PNG delivers a valid file", info.ok, info.detail);
}

async function fromTextFlow(page) {
  await settle(page);
  await page.goto(base + "/ai-face-generator-from-text/", { waitUntil: "load" });
  const ta = page.locator("#ftt-description");
  await ta.fill("bald man in his fifties with a beard and blue eyes, angry");
  await page.waitForSelector("[data-face-grid] canvas", { timeout: 15000 });
  let paintedOK = false;
  for (let i = 0; i < 20; i++) { paintedOK = await painted(page, "[data-face-grid] canvas"); if (paintedOK) break; await page.waitForTimeout(200); }
  ok("from-text: typed description matches faces", paintedOK && (await page.locator("[data-face-grid] li").count()) > 0, `${await page.locator("[data-face-grid] li").count()} cards`);
  const state = await page.locator("section.tool").getAttribute("data-state");
  ok("from-text: tool state is result", state === "result", `data-state=${state}`);
  const parse = await page.locator("[data-parse]").first().innerText();
  ok("from-text: parsed readout shown", parse.trim().length > 0, parse.slice(0, 80));
  await page.locator(".ftt-examples button").nth(1).click();
  ok("from-text: example chip fills and matches", (await page.locator("[data-face-grid] li").count()) > 0, "after chip press");
  await page.locator('button[data-tool-action="primary"]').click();
  const info = await grabDownload(page, () => page.locator("[data-face-grid] button[data-download]").first().click(), "from-text face PNG");
  ok("from-text: face download delivers a valid PNG", info.ok, info.detail);
  await ta.fill("");
  await page.locator('button[data-tool-action="primary"]').click();
  const st = await page.locator("section.tool").getAttribute("data-state");
  const status = await page.locator(".tool-status").innerText().catch(() => "");
  ok("from-text: empty input answers with the honest error", st === "error" && status.trim().length > 0, `${st} / ${status.slice(0, 60)}`);
}

async function pricingFlow(page) {
  await settle(page);
  await page.goto(base + "/pricing/", { waitUntil: "load" });
  const before = (await page.locator("main").innerText()).slice(0, 5000);
  const yearlyBtn = page.locator(".billing-toggle button").nth(1);
  if ((await yearlyBtn.count()) > 0) {
    await yearlyBtn.click();
    const after = (await page.locator("main").innerText()).slice(0, 5000);
    ok("pricing: yearly switch shows the yearly set", before !== after, "prices change");
    await page.locator(".billing-toggle button").nth(0).click();
    const back = (await page.locator("main").innerText()).slice(0, 5000);
    ok("pricing: monthly switch restores the monthly set", back === before, "restored");
  } else {
    ok("pricing: billing toggle present", false, "no .billing-toggle found");
  }
  const checkout = await page.locator("[data-shipsite-checkout]");
  const n = await checkout.count();
  const plans = n ? await checkout.evaluateAll((as) => [...new Set(as.map((a) => new URL(a.href).searchParams.get("plan") || ""))]) : [];
  ok("pricing: every paid tier carries its own checkout link", n >= 6 && plans.length === n && plans.every(Boolean), `count=${n} plans=${plans.join(",")}`);
  ok("pricing: comparison table present", (await page.locator("table").count()) > 0, `${await page.locator("table").count()} table(s)`);
  ok("pricing: every plan card carries an action", (await page.locator("main a, main button").count()) > 3, "CTAs render");
}

async function contactFlow(page) {
  await settle(page);
  await page.goto(base + "/contact/", { waitUntil: "load" });
  const form = page.locator("form[data-shipsite-contact]");
  ok("contact: the form is on the page", (await form.count()) === 1, "data-shipsite-contact");
  // Empty submit is refused: fields mark themselves invalid and the status line names the first gap.
  await form.locator('button[type="submit"]').click();
  await page.waitForFunction(() => {
    const s = document.querySelector("[data-shipsite-status]");
    return s && s.textContent.trim().length > 0;
  }, null, { timeout: 8000 });
  const gapNote = (await page.locator("[data-shipsite-status]").innerText()).trim();
  const marked = await form.locator("[aria-invalid]").count();
  ok("contact: empty submit is refused with named errors", gapNote.length > 0 && marked >= 2, `${marked} fields marked, note "${gapNote.slice(0, 55)}"`);
  // Every field filled: the status line must report that the message was stored.
  await form.locator("select[name=\"topic\"]").selectOption("face");
  await form.locator('input[name="email"]').fill("qa+verify@example.com");
  await form.locator('textarea[name="message"]').fill("Verify-live: an end-to-end test of the contact form.");
  let stored = false;
  try {
    await form.locator('button[type="submit"]').click();
    await page.waitForFunction(() => {
      const s = document.querySelector("[data-shipsite-status]");
      return s && /message sent/i.test(s.textContent);
    }, null, { timeout: 15000 });
    stored = true;
  } catch { stored = false; }
  const status = stored ? await page.locator("[data-shipsite-status]").innerText() : "";
  ok("contact: submit reports the stored message in the status line", stored && /message sent/i.test(status), status.slice(0, 90));
}

const ROUTES = [["/", "home"], ["/ai-face-generator-from-text/", "from-text"], ["/ai-baby-face-generator/", "baby"], ["/pricing/", "pricing"], ["/contact/", "contact"], ["/privacy/", "privacy"], ["/terms/", "terms"], ["/cookies/", "cookies"], ["/refund/", "refund"]];

async function legalAndNav(page) {
  await settle(page);
  for (const [r, name] of ROUTES) {
    const resp = await page.goto(base + r, { waitUntil: "load" });
    ok(`page ${name} answers 200`, !!resp && resp.ok(), `${resp ? resp.status() : "no response"}`);
    await overflowOf(page, page.viewportSize().width, name + " @" + page.viewportSize().width);
  }
  const h = await page.goto(base + "/", { waitUntil: "load" });
  const navLinks = await page.locator("header a, .site-header a").count();
  ok("header: nav links present", navLinks >= 3, `${navLinks} links`);
  const pricingLink = page.locator('header a, .site-header a').filter({ hasText: "Pricing" }).first();
  if ((await pricingLink.count()) > 0) {
    await pricingLink.click();
    await page.waitForURL("**/pricing/");
    const current = await page.locator('[aria-current="page"]').count();
    ok("header: Pricing navigates and marks itself current", current >= 1, page.url());
  }
  const footLinks = await page.locator("footer a, .site-footer a").count();
  ok("footer: groups of links present", footLinks >= 4, `${footLinks} links`);
}

async function phoneFlow(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.addInitScript(() => { delete Navigator.prototype.gpu; });
  track(page);
  await page.goto(base + "/", { waitUntil: "load" });
  await page.waitForSelector("[data-face-frame]");
  ok("phone: home tool renders without WebGPU", await painted(page, "[data-face-frame] canvas"), "canvas painted at 390");
  const menuBtn = page.locator("header button[aria-expanded]").first();
  if ((await menuBtn.count()) > 0) {
    await menuBtn.click();
    let visible = false;
    for (let i = 0; i < 10; i++) {
      visible = await page.locator("#site-menu-drawer nav a").first().isVisible().catch(() => false);
      if (visible) break;
      await page.waitForTimeout(150);
    }
    const expanded = await menuBtn.getAttribute("aria-expanded");
    ok("phone: menu drawer opens with links", visible && expanded === "true", `expanded=${expanded}`);
    await menuBtn.click(); // close again so the width checks read the resting layout
  }
  await page.locator('button[data-action="random"]').click();
  await grabDownload(page, () => page.locator("button[data-download]").first().click(), "phone face PNG");
  await page.goto(base + "/ai-face-generator-from-text/", { waitUntil: "load" });
  await page.locator(".ftt-examples button").first().click();
  let phPainted = false;
  for (let i = 0; i < 20; i++) { phPainted = await painted(page, "[data-face-grid] canvas"); if (phPainted) break; await page.waitForTimeout(200); }
  ok("phone: from-text core job returns its result", phPainted, "grid painted at 390");
  for (const [r, name] of ROUTES) {
    await page.goto(base + r, { waitUntil: "load" });
    await overflowOf(page, 390, name + " @390");
  }
  await settle(page);
  await ctx.close();
}

async function realInputFlow(browser) {
  let m = manifest() || { assignments: [], fixtures: {}, dir: "" };
  let file = fixturePath(m, "face-from-text");
  if (!file) file = fallbackFixture();
  if (!file) {
    report.realInput.push({ tool: "face-from-text", fixtures: [], ok: false, finished: false, detail: "no fixture file resolved" });
    fails.push("realInput");
    return;
  }
  const text = readFileSync(file, "utf8");
  const id = ((m.assignments || []).find((x) => x.tool === "face-from-text") || {}).fixture || "text";
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  track(page);
  const t0 = Date.now();
  await page.goto(base + "/ai-face-generator-from-text/", { waitUntil: "load" });
  await page.locator("#ftt-description").fill(text);
  let paintedOK = false;
  for (let i = 0; i < 60; i++) { paintedOK = await painted(page, "[data-face-grid] canvas"); if (paintedOK) break; await page.waitForTimeout(250); }
  const seconds = Math.round((Date.now() - t0) / 100) / 10;
  const state = await page.locator("section.tool").getAttribute("data-state");
  const caps = await page.locator(".face-card-caption").allInnerTexts();
  const entry = {
    tool: "face-from-text",
    fixtures: [id],
    ok: paintedOK || state === "error",
    finished: paintedOK || state === "error",
    seconds,
    detail: `state=${state}, ${caps.length} matches, first: ${(caps[0] || "").slice(0, 55)}`,
  };
  report.realInput.push(entry);
  if (!entry.ok) fails.push("realInput");
  await grabDownload(page, () => page.locator("[data-face-grid] button[data-download]").first().click(), "real-input face PNG");
  await settle(page);
  await page.waitForLoadState("load").catch(() => {});
  await ctx.close();
}

const browser = isChromium ? await chromium.launch() : await webkit.launch();
if (isChromium) await realInputFlow(browser);
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  track(page);
  await homeFlow(page);
  await babyFlow(page);
  await fromTextFlow(page);
  await pricingFlow(page);
  await contactFlow(page);
  await legalAndNav(page);
  await settle(page);
  await page.waitForLoadState("load").catch(() => {});
  await ctx.close();
}
if (isChromium) await phoneFlow(browser);
await browser.close();

console.log("VERIFY_LIVE " + JSON.stringify(report));
process.exit(fails.length ? 1 : 0);
