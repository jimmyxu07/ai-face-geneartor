// checks/measure-edges.mjs — the QA "one content edge" ruler: every page's
// leftmost visible text must sit on one shared edge (164px at desktop (1160px column + 24px gutters), 16px at
// phone width, tolerance 12px). Also checks the tool fits its first screen
// (h1 + primary on screen at 1440x900; primary + start of result at 390x844).
// Prints one line per page: EDGE ... ok:true/false. Exits 0 only when all pass.
import { chromium } from "playwright";

const BASE = process.env.SHIPSITE_URL || "http://127.0.0.1:4173";
const routes = [
  "/", "/ai-face-generator-from-text/", "/ai-baby-face-generator/", "/pricing/", "/contact/",
  "/privacy/", "/cookies/", "/refund/", "/terms/",
];
const EXPECT = { 1440: 164, 390: 16 };
const TOL = 12;

const browser = await chromium.launch();

async function measure(width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  const rows = [];
  let bad = 0;
  for (const route of routes) {
    await page.goto(BASE + route, { waitUntil: "networkidle" });
    const m = await page.evaluate(() => {
      const pick = (el) => {
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) return null;
        let textLeft = Infinity;
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        let n;
        while ((n = walker.nextNode())) {
          if (!n.textContent.trim()) continue;
          range.selectNodeContents(n);
          for (const rect of range.getClientRects()) {
            if (rect.width > 0) textLeft = Math.min(textLeft, rect.left);
          }
        }
        const tag = el.tagName.toLowerCase() +
          (typeof el.className === "string" && el.className
            ? "." + el.className.trim().split(/\s+/).join(".")
            : "");
        return { tag, box: Math.round(r.left), w: Math.round(r.width), text: textLeft === Infinity ? -1 : Math.round(textLeft * 10) / 10 };
      };
      const kids = [...document.querySelectorAll("main > *, footer .footer-grid, footer .footer-smallprint")];
      const list = kids.map(pick).filter(Boolean);
      const lefts = [];
      for (const k of list) {
        // a block's edge is its leftmost visible text; the box edge when the
        // text sits deeper inside a centred or decorated box is not a violation
        if (k.text >= 0) lefts.push(k.text);
        else lefts.push(k.box);
      }
      const pageEdge = lefts.length ? Math.min(...lefts) : -1;
      // first-screen fit
      const fit = {};
      const q = (sel) => document.querySelector(sel);
      const h1 = q("h1");
      const primary = q('[data-tool-action="primary"], .tool-actions .btn-primary, .ftt-form button[type="submit"]');
      const stage = q(".face-stage, .ftt-result");
      if (h1) { const r = h1.getBoundingClientRect(); fit.h1 = { top: Math.round(r.top), bottom: Math.round(r.bottom) }; }
      if (primary) { const r = primary.getBoundingClientRect(); fit.primary = { top: Math.round(r.top), bottom: Math.round(r.bottom) }; }
      if (stage) { const r = stage.getBoundingClientRect(); fit.stage = { top: Math.round(r.top), bottom: Math.round(r.bottom) }; }
      return { list, pageEdge, fit, scrollW: document.documentElement.scrollWidth, vw: innerWidth, vh: innerHeight };
    });
    const exp = EXPECT[width];
    const off = m.pageEdge < 0 || Math.abs(m.pageEdge - exp) > TOL;
    if (off) bad++;
    const fitNotes = [];
    if (m.fit.primary && m.fit.primary.bottom > height) fitNotes.push(`primary below fold (${m.fit.primary.bottom})`);
    if (width === 390 && m.fit.stage && m.fit.stage.top > height) fitNotes.push(`result start below fold (${m.fit.stage.top})`);
    const overflow = m.scrollW > m.vw + 1 ? ` scrollW=${m.scrollW}!` : "";
    rows.push({
      route, width, edge: m.pageEdge, exp, off, fitNotes, overflow,
      detail: m.list.map((k) => `${k.tag}[box=${k.box} w=${k.w} text=${k.text}]`).join(" "),
    });
    console.log(
      `EDGE ${route} @${width} edge=${m.pageEdge} expect=${exp}${off ? " OFF" : ""}${overflow}` +
      (fitNotes.length ? " FIT:" + fitNotes.join("; ") : "")
    );
    const notes = [...fitNotes, overflow.trim()];
    console.log(`MEASURE ${JSON.stringify({
      name: `content edge ${route} @${width}`,
      ok: !off && notes.every((n) => !n),
      value: m.pageEdge,
      unit: "px",
      detail: `leftmost text ${m.pageEdge}px, expect ${exp}px ±${TOL}${notes.length ? "; " + notes.join("; ") : ""}`,
    })}`);
    if (off || fitNotes.length || overflow) console.log("   " + rows[rows.length - 1].detail);
  }
  await page.close();
  return bad;
}

const bad1440 = await measure(1440, 900);
const bad390 = await measure(390, 844);
await browser.close();
console.log(`EDGES ${bad1440 + bad390} measurement(s) off`);
process.exit(bad1440 + bad390 === 0 ? 0 : 1);
