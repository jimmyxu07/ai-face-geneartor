import { chromium } from "playwright";
import fs from "node:fs";

const base = process.env.SHIPSITE_URL || "http://localhost:4173";
const dir = ".cache/shots";
fs.mkdirSync(dir, { recursive: true });

let failures = 0;
const measure = (name, ok, value, unit, detail) => {
  if (!ok) failures += 1;
  console.log(`MEASURE ${JSON.stringify({ name, ok, value, unit, detail })}`);
};

const browser = await chromium.launch();

async function snapshot(width, height, mobile, path, shot) {
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
  });
  try {
    await page.goto(base + path, { waitUntil: "networkidle", timeout: 20000 });
    await page.waitForTimeout(400);
    const data = await page.evaluate((sels) => {
      const rect = (el) => {
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return {
          top: Math.round(b.top + window.scrollY),
          bottom: Math.round(b.bottom),
          left: Math.round(b.left),
          right: Math.round(b.right),
          width: Math.round(b.width),
          height: Math.round(b.height),
        };
      };
      const out = {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        pageHeight: document.documentElement.scrollHeight,
      };
      for (const [k, s] of Object.entries(sels)) out[k] = rect(document.querySelector(s));
      out.buttons = [...document.querySelectorAll("button, [role=button]")].map((b) => {
        const bb = b.getBoundingClientRect();
        return {
          label: ((b.getAttribute("aria-label") || b.textContent || "") + "")
            .trim()
            .replace(/\s+/g, " ")
            .slice(0, 40),
          top: Math.round(bb.top + window.scrollY),
          bottom: Math.round(bb.bottom),
          height: Math.round(bb.height),
          width: Math.round(bb.width),
          left: Math.round(bb.left),
        };
      });
      return out;
    }, selsFor(path));
    await page.screenshot({ path: `${dir}/${shot}.jpg`, type: "jpeg", quality: 72 });
    return data;
  } finally {
    await page.close();
  }
}

function selsFor(path) {
  if (path === "/")
    return { header: "header", h1: "h1", tool: "[data-operation]", canvas: ".face-canvas", stage: ".face-stage" };
  return { header: "header", h1: "h1", tool: "[data-operation]" };
}

// ---- Home, desktop 1440x900
const hd = await snapshot(1440, 900, false, "/", "home-1440");
measure("home desktop overflow", hd.scrollWidth <= 1440, hd.scrollWidth, "px", `page height ${hd.pageHeight}`);
measure("home desktop tool present", !!hd.tool, hd.tool ? hd.tool.width : 0, "px",
  hd.tool ? `tool x=${hd.tool.left} w=${hd.tool.width} top=${hd.tool.top} bottom=${hd.tool.bottom}` : "missing [data-operation]");
if (hd.tool && hd.canvas) {
  const twoCol = hd.canvas.left >= hd.tool.left + hd.tool.width / 2;
  measure("home desktop canvas right column", twoCol, hd.canvas.left, "px",
    `tool x=${hd.tool.left} w=${hd.tool.width}, canvas x=${hd.canvas.left} w=${hd.canvas.width}`);
}
const dlD = hd.buttons.find((b) => /download/i.test(b.label));
measure("home desktop download inside 900", !!dlD && dlD.bottom <= 900, dlD ? dlD.bottom : -1, "px",
  dlD ? `${dlD.label} bottom=${dlD.bottom} h=${dlD.height}` : "no download button");
const smallBtnD = hd.buttons.filter((b) => b.height > 0).sort((a, b) => a.height - b.height)[0];
measure("home desktop min button height", !smallBtnD || smallBtnD.height >= 24, smallBtnD ? smallBtnD.height : 24, "px",
  smallBtnD ? `smallest "${smallBtnD.label}" h=${smallBtnD.height}` : "no buttons");

// ---- Home, phone 390x844
const hp = await snapshot(390, 844, true, "/", "home-390");
measure("home phone overflow", hp.scrollWidth <= 390, hp.scrollWidth, "px", `page height ${hp.pageHeight}`);
const dlP = hp.buttons.find((b) => /download/i.test(b.label));
measure("home phone download inside 844", !!dlP && dlP.bottom <= 844, dlP ? dlP.bottom : -1, "px",
  dlP ? `${dlP.label} bottom=${dlP.bottom} h=${dlP.height}` : "no download button");
const firstCtl = hp.buttons.filter((b) => b.height > 0).sort((a, b) => a.top - b.top)[0];
measure("home phone first control upper half", !firstCtl || firstCtl.top <= 422, firstCtl ? firstCtl.top : 0, "px",
  firstCtl ? `first "${firstCtl.label}" top=${firstCtl.top}` : "no buttons");
if (hp.canvas) measure("home phone canvas present", true, hp.canvas.height, "px", `h=${hp.canvas.height} top=${hp.canvas.top}`);

// ---- Other pages, overflow + shots at 1440
for (const [path, shot] of [
  ["/ai-face-generator-from-text/", "from-text-1440"],
  ["/ai-baby-face-generator/", "baby-1440"],
  ["/pricing/", "pricing-1440"],
  ["/contact/", "contact-1440"],
]) {
  const d = await snapshot(1440, 900, false, path, shot);
  measure(`${shot} overflow`, d.scrollWidth <= 1440, d.scrollWidth, "px", `page height ${d.pageHeight}`);
}

await browser.close();
console.log(failures === 0 ? "MEASURE_LAYOUT PASS" : `MEASURE_LAYOUT FAIL (${failures})`);
process.exit(failures === 0 ? 0 : 1);
