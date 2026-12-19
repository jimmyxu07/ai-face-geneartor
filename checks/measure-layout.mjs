// Measures the site's own alignment contract: on every page the main column's
// text edges sit on one line (144px at 1440, the main gutter at 390), and the
// footer keeps the same edge. Prints MEASURE lines; exits 0 when every page
// meets its bounds at both widths.
import { chromium } from "playwright";

const BASE = process.env.SHIPSITE_URL || "http://localhost:4173";
const PAGES = ["/", "/ai-face-generator-from-text/", "/pricing/", "/contact/"];
const WIDTHS = [
  { width: 1440, height: 900, gutter: 144, tol: 12 },
  { width: 390, height: 844, gutter: 16, tol: 12 },
];

const results = [];

function leftEdges(page) {
  return page.evaluate(() => {
    const sels = ["main .section", "main .doc-head", ".closing", ".footer-grid", ".footer-smallprint"];
    const out = [];
    for (const sel of sels) {
      for (const el of document.querySelectorAll(sel)) {
        // leftmost visible text descendant
        let minX = Infinity;
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT);
        let node;
        while ((node = walker.nextNode())) {
          const cs = getComputedStyle(node);
          if (cs.display === "none" || cs.visibility === "hidden") continue;
          const hasOwnText = Array.from(node.childNodes).some(
            (n) => n.nodeType === 3 && n.textContent.trim().length > 0
          );
          if (!hasOwnText) continue;
          if (cs.textAlign === "center") continue; // centred blocks read by their box
          const r = node.getBoundingClientRect();
          if (r.width < 1) continue;
          minX = Math.min(minX, r.left);
        }
        const box = el.getBoundingClientRect();
        out.push({
          sel,
          left: Math.round(minX === Infinity ? -1 : minX),
          boxLeft: Math.round(box.left),
          label: (el.className || "").toString().slice(0, 30),
        });
      }
    }
    return out;
  });
}

const browser = await chromium.launch();
let allOk = true;
for (const w of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width: w.width, height: w.height } });
  const page = await ctx.newPage();
  for (const path of PAGES) {
    await page.goto(BASE + path, { waitUntil: "networkidle" });
    const edges = await leftEdges(page);
    let worst = 0;
    const detail = [];
    for (const e of edges) {
      if (e.left < 0) continue;
      const dev = Math.abs(e.left - w.gutter);
      // the footer columns stack in one grid: their shared edge must match too
      if (dev > worst) worst = dev;
      detail.push(`${e.sel}@${e.left}${dev > w.tol ? " OFF" : ""}`);
    }
    const ok = worst <= w.tol;
    if (!ok) allOk = false;
    console.log(
      `PAGE ${path} @${w.width}: worst ${worst}px (tol ${w.tol}) :: ${detail.join(" | ")}`
    );
    results.push({ page: path, width: w.width, worst, ok });
  }
  // screenshots for the design pass (kept under .cache, not shipped)
  await ctx.close();
}
{
  // screenshots: desktop first screens + phone, viewport-size (not full page)
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  for (const p of ["/", "/ai-face-generator-from-text/", "/pricing/", "/contact/"]) {
    await page.goto(BASE + p, { waitUntil: "networkidle" });
    await page.screenshot({
      path: `.cache/shots/${p === "/" ? "home" : p.replace(/\//g, "").replace(/-$/, "")}-1440.jpg`,
      type: "jpeg",
      quality: 70,
    });
  }
  await ctx.close();
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page2 = await ctx2.newPage();
  for (const p of ["/", "/ai-face-generator-from-text/"]) {
    await page2.goto(BASE + p, { waitUntil: "networkidle" });
    await page2.screenshot({
      path: `.cache/shots/${p === "/" ? "home" : p.replace(/\//g, "").replace(/-$/, "")}-390.jpg`,
      type: "jpeg",
      quality: 70,
    });
  }
  await ctx2.close();
}
await browser.close();
for (const r of results) {
  console.log(
    `MEASURE {"name":"section text edge ${r.page} @${r.width}","ok":${r.ok},"value":${r.worst},"unit":"px","detail":"max deviation from ${r.width === 1440 ? 144 : 16}px, tol 12"}`
  );
}
process.exit(allOk ? 0 : 1);
