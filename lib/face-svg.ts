// The portrait renderer: turns one FaceParams into a standalone SVG portrait of
// a person who does not exist. Pure string building — no DOM — so the same
// output feeds the inline preview, the <canvas> raster (parameter generator)
// and the downloadable PNG. Same params and seed, same portrait, every time.

import { persona, mixColor, shade, tint, rng } from "./faces";
import type { EyeColor, FaceParams } from "./faces";

const EYE_HEX: Record<EyeColor, string> = {
  "brown": "#5C3A26",
  "blue": "#4E7FA8",
  "green": "#3F7D58",
  "hazel": "#8C6A3E",
  "grey": "#7D8A91",
  "black": "#26201C",
};

const n = (v: number): number => Math.round(v * 10) / 10;

function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function faceSvg(face: FaceParams, label?: string): string {
  const p = persona(face);
  const cx = p.cx;
  const id = p.id;
  const top = p.faceTop;
  const bot = p.chinY;
  const cy = p.faceCy;
  const rx = p.rx;
  const eyeHex = EYE_HEX[face.eyeColor];
  const surprised = face.emotion === "surprise";
  const smiling = face.emotion === "smile";
  const serious = face.emotion === "serious";

  const eyeRy = surprised ? p.eyeRy * 1.18 : smiling ? p.eyeRy * 0.96 : p.eyeRy;
  const irisR = surprised ? p.irisR * 0.92 : p.irisR;
  const irisDy = surprised ? -1.8 : 0;
  const browY = p.browY + (surprised ? -5.5 : serious ? 1.5 : 0);
  const browArch = surprised ? 4.2 : serious ? (face.sex === "male" ? 0.8 : 1.6) : 2.4;
  const browIn = serious ? 2.6 : 0;
  const hTop = top - p.vol - (p.coils ? 6 : 0);
  const fringe = p.hairStyle === 1;
  const hl = fringe ? top + 46 : p.receding ? top + 32 : p.coils ? top + 26 : top + 18;

  const s: string[] = [];

  // ---- defs -----------------------------------------------------------------
  s.push(`<defs>`
    + `<radialGradient id="${id}bg" cx="50%" cy="36%" r="80%"><stop offset="0" stop-color="${tint(p.backdrop, 0.10)}"/><stop offset="1" stop-color="${shade(p.backdrop, 0.12)}"/></radialGradient>`
    + `<radialGradient id="${id}ir" cx="42%" cy="38%" r="62%"><stop offset="0" stop-color="${tint(eyeHex, 0.30)}"/><stop offset="0.6" stop-color="${eyeHex}"/><stop offset="1" stop-color="${shade(eyeHex, 0.40)}"/></radialGradient>`
    + `<radialGradient id="${id}sk" cx="46%" cy="40%" r="72%"><stop offset="0" stop-color="${tint(p.skin, 0.10)}"/><stop offset="0.75" stop-color="${p.skin}"/><stop offset="1" stop-color="${p.skinShade}"/></radialGradient>`
    + `<clipPath id="${id}fc"><path d="M ${n(cx - rx)} ${n(cy - 36)} C ${n(cx - rx - 2)} ${n(cy - 92)} ${n(cx - rx + 30)} ${n(top)} ${n(cx)} ${n(top)} C ${n(cx + rx - 30)} ${n(top)} ${n(cx + rx + 2)} ${n(cy - 92)} ${n(cx + rx)} ${n(cy - 36)} C ${n(cx + rx)} ${n(cy + 26)} ${n(cx + p.jawW)} ${n(bot - 13)} ${n(cx)} ${n(bot)} C ${n(cx - p.jawW)} ${n(bot - 13)} ${n(cx - rx)} ${n(cy + 26)} ${n(cx - rx)} ${n(cy - 36)} Z"/></clipPath>`
    + `</defs>`);

  // ---- backdrop -------------------------------------------------------------
  s.push(`<rect width="340" height="400" fill="url(#${id}bg)"/>`);

  // ---- shoulders ------------------------------------------------------------
  const shX = face.sex === "male" ? 126 : 118;
  s.push(`<path d="M ${n(cx - shX)} 400 C ${n(cx - shX + 4)} 334 ${n(cx - 82)} 302 ${n(cx - 40)} ${n(bot + 14)} Q ${n(cx)} ${n(bot + 24)} ${n(cx + 40)} ${n(bot + 14)} C ${n(cx + 82)} 302 ${n(cx + shX - 4)} 334 ${n(cx + shX)} 400 Z" fill="${p.shirt}"/>`);
  s.push(`<path d="M ${n(cx - 34)} ${n(bot + 16)} Q ${n(cx)} ${n(bot + 26)} ${n(cx + 34)} ${n(bot + 16)}" fill="none" stroke="${shade(p.shirt, 0.3)}" stroke-width="3" stroke-linecap="round"/>`);

  // ---- ears -----------------------------------------------------------------
  s.push(`<ellipse cx="${n(cx - rx - 1)}" cy="${n(cy + 2)}" rx="8.5" ry="${n(p.earR)}" fill="${p.skin}"/>`);
  s.push(`<ellipse cx="${n(cx + rx + 1)}" cy="${n(cy + 2)}" rx="8.5" ry="${n(p.earR)}" fill="${p.skin}"/>`);
  s.push(`<ellipse cx="${n(cx - rx - 1)}" cy="${n(cy + 2)}" rx="4" ry="${n(p.earR * 0.55)}" fill="${p.skinShade}" opacity="0.45"/>`);
  s.push(`<ellipse cx="${n(cx + rx + 1)}" cy="${n(cy + 2)}" rx="4" ry="${n(p.earR * 0.55)}" fill="${p.skinShade}" opacity="0.45"/>`);

  // ---- hair behind the head (medium and long) --------------------------------
  if (face.hairLength !== "short") {
    const long = face.hairLength === "long";
    const bottom = long ? bot + 92 : cy + 44;
    const bulge = long ? 17 : 6;
    s.push(`<path d="M ${n(cx - rx - 11)} ${n(cy - 48)} C ${n(cx - rx - 16)} ${n(top - 22)} ${n(cx - rx + 18)} ${n(hTop - 5)} ${n(cx)} ${n(hTop - 4)} C ${n(cx + rx - 18)} ${n(hTop - 5)} ${n(cx + rx + 16)} ${n(top - 22)} ${n(cx + rx + 11)} ${n(cy - 48)} C ${n(cx + rx + bulge + 2)} ${n(cy + 8)} ${n(cx + rx + bulge)} ${n(bottom - 24)} ${n(cx + 8)} ${n(bottom)} C ${n(cx - rx - bulge)} ${n(bottom - 24)} ${n(cx - rx - bulge - 2)} ${n(cy + 8)} ${n(cx - rx - 11)} ${n(cy - 48)} Z" fill="${p.hairC}"/>`);
    s.push(`<path d="M ${n(cx + rx + bulge - 5)} ${n(cy + 10)} C ${n(cx + rx + bulge - 4)} ${n(cy + 50)} ${n(cx + rx + bulge - 3)} ${n(bottom - 34)} ${n(cx + 6)} ${n(bottom - 14)}" fill="none" stroke="${p.hairLo}" stroke-width="3" opacity="0.5"/>`);
    s.push(`<path d="M ${n(cx - rx - bulge + 5)} ${n(cy + 10)} C ${n(cx - rx - bulge + 4)} ${n(cy + 50)} ${n(cx - rx - bulge + 3)} ${n(bottom - 34)} ${n(cx - 6)} ${n(bottom - 14)}" fill="none" stroke="${p.hairLo}" stroke-width="3" opacity="0.5"/>`);
  }

  // ---- neck (over the back hair, so long hair frames the jaw, never wraps it) -
  s.push(`<path d="M ${n(cx - p.neckW + 3)} ${n(bot - 10)} L ${n(cx - p.neckW + 5)} ${n(bot + 18)} Q ${n(cx)} ${n(bot + 40)} ${n(cx + p.neckW - 5)} ${n(bot + 18)} L ${n(cx + p.neckW - 3)} ${n(bot - 10)} Z" fill="${p.skin}"/>`);
  s.push(`<ellipse cx="${n(cx)}" cy="${n(bot + 3)}" rx="${n(p.neckW * 0.8)}" ry="6.5" fill="${p.skinShade}" opacity="0.5"/>`);

  // ---- face -----------------------------------------------------------------
  s.push(`<path d="M ${n(cx - rx)} ${n(cy - 36)} C ${n(cx - rx - 2)} ${n(cy - 92)} ${n(cx - rx + 30)} ${n(top)} ${n(cx)} ${n(top)} C ${n(cx + rx - 30)} ${n(top)} ${n(cx + rx + 2)} ${n(cy - 92)} ${n(cx + rx)} ${n(cy - 36)} C ${n(cx + rx)} ${n(cy + 26)} ${n(cx + p.jawW)} ${n(bot - 13)} ${n(cx)} ${n(bot)} C ${n(cx - p.jawW)} ${n(bot - 13)} ${n(cx - rx)} ${n(cy + 26)} ${n(cx - rx)} ${n(cy - 36)} Z" fill="url(#${id}sk)"/>`);
  s.push(`<g clip-path="url(#${id}fc)">`);
  s.push(`<ellipse cx="${n(cx - rx * 0.74)}" cy="${n(cy + 6)}" rx="15" ry="56" fill="${p.skinShade}" opacity="0.28"/>`);
  s.push(`<ellipse cx="${n(cx + rx * 0.74)}" cy="${n(cy + 6)}" rx="15" ry="56" fill="${p.skinShade}" opacity="0.28"/>`);
  s.push(`<ellipse cx="${n(cx)}" cy="${n(top + 34)}" rx="44" ry="24" fill="${p.skinLight}" opacity="0.35"/>`);
  s.push(`<ellipse cx="${n(cx)}" cy="${n(bot - 10)}" rx="20" ry="9" fill="${p.skinShade}" opacity="0.20"/>`);
  if (p.blush) {
    s.push(`<ellipse cx="${n(cx - 44)}" cy="${n(cy + 38)}" rx="17" ry="10" fill="#D97B6C" opacity="${face.age === "0-2" || face.age === "3-12" ? 0.22 : 0.15}"/>`);
    s.push(`<ellipse cx="${n(cx + 44)}" cy="${n(cy + 38)}" rx="17" ry="10" fill="#D97B6C" opacity="${face.age === "0-2" || face.age === "3-12" ? 0.22 : 0.15}"/>`);
  }

  // ---- brows ----------------------------------------------------------------
  for (const side of [-1, 1]) {
    const ex = cx + side * p.eyeSp;
    const by = browY;
    const d = side === -1
      ? `M ${n(ex - p.eyeRx - 5)} ${n(by)} Q ${n(ex)} ${n(by - browArch)} ${n(ex + p.eyeRx + 4)} ${n(by + browIn)}`
      : `M ${n(ex - p.eyeRx - 4)} ${n(by + browIn)} Q ${n(ex)} ${n(by - browArch)} ${n(ex + p.eyeRx + 5)} ${n(by)}`;
    s.push(`<path d="${d}" fill="none" stroke="${p.browC}" stroke-width="${n(p.browT)}" stroke-linecap="round"/>`);
  }

  // ---- eyes -----------------------------------------------------------------
  for (const side of [-1, 1]) {
    const ex = cx + side * p.eyeSp;
    if (p.crease) {
      s.push(`<path d="M ${n(ex - p.eyeRx * 0.85)} ${n(p.eyeY - eyeRy - 6)} Q ${n(ex)} ${n(p.eyeY - eyeRy - 10)} ${n(ex + p.eyeRx * 0.85)} ${n(p.eyeY - eyeRy - 6)}" fill="none" stroke="${p.skinShade}" stroke-width="1.4" opacity="0.5"/>`);
    }
    s.push(`<ellipse cx="${n(ex)}" cy="${n(p.eyeY)}" rx="${n(p.eyeRx)}" ry="${n(eyeRy)}" fill="#FCFCFA"/>`);
    s.push(`<circle cx="${n(ex)}" cy="${n(p.eyeY + irisDy)}" r="${n(irisR)}" fill="url(#${id}ir)"/>`);
    s.push(`<circle cx="${n(ex)}" cy="${n(p.eyeY + irisDy)}" r="${n(irisR)}" fill="none" stroke="${shade(eyeHex, 0.45)}" stroke-width="1.2" opacity="0.7"/>`);
    s.push(`<circle cx="${n(ex)}" cy="${n(p.eyeY + irisDy)}" r="${n(irisR * 0.44)}" fill="#1A1512"/>`);
    s.push(`<circle cx="${n(ex - irisR * 0.34)}" cy="${n(p.eyeY + irisDy - irisR * 0.38)}" r="${n(irisR * 0.2)}" fill="#FFFFFF" opacity="0.92"/>`);
    s.push(`<circle cx="${n(ex + irisR * 0.32)}" cy="${n(p.eyeY + irisDy + irisR * 0.30)}" r="${n(irisR * 0.10)}" fill="#FFFFFF" opacity="0.5"/>`);
    s.push(`<path d="M ${n(ex - p.eyeRx)} ${n(p.eyeY - 1.5)} Q ${n(ex)} ${n(p.eyeY - eyeRy - 2.5)} ${n(ex + p.eyeRx)} ${n(p.eyeY - 1.5)}" fill="none" stroke="${p.skinDeep}" stroke-width="2.4" stroke-linecap="round"/>`);
    s.push(`<path d="M ${n(ex - p.eyeRx * 0.85)} ${n(p.eyeY + eyeRy * 0.55)} Q ${n(ex)} ${n(p.eyeY + eyeRy + (smiling ? -0.5 : 1.5))} ${n(ex + p.eyeRx * 0.85)} ${n(p.eyeY + eyeRy * 0.55)}" fill="none" stroke="${p.skinShade}" stroke-width="1.3" opacity="0.6"/>`);
    if (face.sex === "female") {
      const w = face.age === "0-2" || face.age === "3-12" ? 1.4 : 1.8;
      s.push(`<path d="M ${n(ex + side * p.eyeRx * 0.7)} ${n(p.eyeY - eyeRy - 1.5)} L ${n(ex + side * (p.eyeRx + 5))} ${n(p.eyeY - eyeRy - 5)}" stroke="${p.browC}" stroke-width="${w}" stroke-linecap="round"/>`);
      s.push(`<path d="M ${n(ex + side * p.eyeRx * 0.95)} ${n(p.eyeY - eyeRy * 0.6)} L ${n(ex + side * (p.eyeRx + 6))} ${n(p.eyeY - eyeRy * 0.9)}" stroke="${p.browC}" stroke-width="${w}" stroke-linecap="round"/>`);
    }
    if (p.lidHood) {
      s.push(`<path d="M ${n(ex - p.eyeRx * 0.9)} ${n(p.eyeY - eyeRy - 2)} Q ${n(ex)} ${n(p.eyeY - eyeRy - 5.5)} ${n(ex + p.eyeRx * 0.9)} ${n(p.eyeY - eyeRy - 2)}" fill="none" stroke="${p.skinShade}" stroke-width="1.6" opacity="0.6"/>`);
      s.push(`<path d="M ${n(ex - p.eyeRx * 0.7)} ${n(p.eyeY + eyeRy + 3.5)} Q ${n(ex)} ${n(p.eyeY + eyeRy + 6.5)} ${n(ex + p.eyeRx * 0.7)} ${n(p.eyeY + eyeRy + 3.5)}" fill="none" stroke="${p.skinShade}" stroke-width="1.1" opacity="0.45"/>`);
    }
    if (p.wrinkle === 2) {
      const ox = ex + side * (p.eyeRx + 2);
      const oy = p.eyeY - 1;
      s.push(`<path d="M ${n(ox)} ${n(oy)} L ${n(ox + side * 8)} ${n(oy - 4)} M ${n(ox)} ${n(oy)} L ${n(ox + side * 9)} ${n(oy)} M ${n(ox)} ${n(oy)} L ${n(ox + side * 8)} ${n(oy + 4)}" stroke="${p.skinShade}" stroke-width="1.2" opacity="0.35" fill="none"/>`);
    }
  }

  // ---- nose -----------------------------------------------------------------
  s.push(`<path d="M ${n(cx)} ${n(p.eyeY + 4)} L ${n(cx - 1.5)} ${n(p.noseTip - 10)}" stroke="${p.skinShade}" stroke-width="3.5" opacity="${p.crease ? 0.22 : 0.3}" stroke-linecap="round"/>`);
  s.push(`<ellipse cx="${n(cx)}" cy="${n(p.noseTip - 2)}" rx="${n(p.noseW * 0.55)}" ry="4.5" fill="${p.skinLight}" opacity="0.55"/>`);
  s.push(`<path d="M ${n(cx - p.noseW)} ${n(p.noseTip + 1)} Q ${n(cx - p.noseW - 1.5)} ${n(p.noseTip - 3.5)} ${n(cx - p.noseW + 3.5)} ${n(p.noseTip - 5.5)}" fill="none" stroke="${p.skinShade}" stroke-width="2" opacity="0.55"/>`);
  s.push(`<path d="M ${n(cx + p.noseW)} ${n(p.noseTip + 1)} Q ${n(cx + p.noseW + 1.5)} ${n(p.noseTip - 3.5)} ${n(cx + p.noseW - 3.5)} ${n(p.noseTip - 5.5)}" fill="none" stroke="${p.skinShade}" stroke-width="2" opacity="0.55"/>`);
  s.push(`<ellipse cx="${n(cx - p.noseW * 0.45)}" cy="${n(p.noseTip + 0.5)}" rx="2.8" ry="2" fill="${p.skinDeep}" opacity="0.6"/>`);
  s.push(`<ellipse cx="${n(cx + p.noseW * 0.45)}" cy="${n(p.noseTip + 0.5)}" rx="2.8" ry="2" fill="${p.skinDeep}" opacity="0.6"/>`);

  // ---- mouth ----------------------------------------------------------------
  const my = p.mouthY;
  const mx = cx;
  const mw = p.mouthW;
  if (smiling) {
    s.push(`<path d="M ${n(mx - mw)} ${n(my - 3)} Q ${n(mx)} ${n(my + 6)} ${n(mx + mw)} ${n(my - 3)}" fill="none" stroke="${p.lipDark}" stroke-width="2.2" stroke-linecap="round"/>`);
    s.push(`<path d="M ${n(mx - mw + 7)} ${n(my - 1.5)} Q ${n(mx)} ${n(my + 4.5)} ${n(mx + mw - 7)} ${n(my - 1.5)} L ${n(mx + mw - 10)} ${n(my + 4)} Q ${n(mx)} ${n(my + 8)} ${n(mx - mw + 10)} ${n(my + 4)} Z" fill="#FAFAF7" opacity="0.95"/>`);
    s.push(`<path d="M ${n(mx - mw * 0.72)} ${n(my + 6)} Q ${n(mx)} ${n(my + 15)} ${n(mx + mw * 0.72)} ${n(my + 6)}" fill="none" stroke="${p.lipC}" stroke-width="4.5" opacity="0.9" stroke-linecap="round"/>`);
  } else if (surprised) {
    s.push(`<ellipse cx="${n(mx)}" cy="${n(my + 4)}" rx="${n(mw * 0.52)}" ry="10" fill="#5C262F"/>`);
    s.push(`<path d="M ${n(mx - mw * 0.4)} ${n(my - 3)} Q ${n(mx)} ${n(my - 1.2)} ${n(mx + mw * 0.4)} ${n(my - 3)} L ${n(mx + mw * 0.4)} ${n(my + 0.5)} Q ${n(mx)} ${n(my + 2)} ${n(mx - mw * 0.4)} ${n(my + 0.5)} Z" fill="#FAFAF7" opacity="0.95"/>`);
    s.push(`<path d="M ${n(mx - mw * 0.58)} ${n(my - 3.5)} Q ${n(mx)} ${n(my - 7)} ${n(mx + mw * 0.58)} ${n(my - 3.5)}" fill="none" stroke="${p.lipDark}" stroke-width="2"/>`);
    s.push(`<path d="M ${n(mx - mw * 0.6)} ${n(my + 12)} Q ${n(mx)} ${n(my + 18)} ${n(mx + mw * 0.6)} ${n(my + 12)}" fill="none" stroke="${p.lipC}" stroke-width="4" opacity="0.9" stroke-linecap="round"/>`);
  } else if (serious) {
    s.push(`<path d="M ${n(mx - mw + 3)} ${n(my + 2.5)} Q ${n(mx)} ${n(my - 1)} ${n(mx + mw - 3)} ${n(my + 2.5)}" fill="none" stroke="${p.lipDark}" stroke-width="2.4" stroke-linecap="round"/>`);
    s.push(`<path d="M ${n(mx - mw * 0.6)} ${n(my + 6)} Q ${n(mx)} ${n(my + 12)} ${n(mx + mw * 0.6)} ${n(my + 6)}" fill="none" stroke="${p.lipC}" stroke-width="3.5" opacity="0.4"/>`);
  } else {
    s.push(`<path d="M ${n(mx - mw + 3)} ${n(my + 0.5)} Q ${n(mx)} ${n(my + 4.5)} ${n(mx + mw - 3)} ${n(my + 0.5)}" fill="none" stroke="${p.lipDark}" stroke-width="2.4" stroke-linecap="round"/>`);
    s.push(`<path d="M ${n(mx - mw * 0.6)} ${n(my + 5.5)} Q ${n(mx)} ${n(my + 12)} ${n(mx + mw * 0.6)} ${n(my + 5.5)}" fill="none" stroke="${p.lipC}" stroke-width="3.5" opacity="0.55"/>`);
  }

  // ---- age lines, freckles, stubble ------------------------------------------
  if (p.wrinkle === 1) {
    for (const side of [-1, 1]) {
      s.push(`<path d="M ${n(cx + side * (p.noseW + 7))} ${n(p.noseTip + 5)} Q ${n(cx + side * (mw + 8))} ${n(my + 2)} ${n(cx + side * (mw * 0.75))} ${n(my + 9)}" fill="none" stroke="${p.skinShade}" stroke-width="1.4" opacity="0.3"/>`);
    }
  }
  if (p.wrinkle === 2) {
    s.push(`<path d="M ${n(cx - 36)} ${n(top + 29)} Q ${n(cx)} ${n(top + 25)} ${n(cx + 36)} ${n(top + 29)}" fill="none" stroke="${p.skinShade}" stroke-width="1.5" opacity="0.4"/>`);
    s.push(`<path d="M ${n(cx - 30)} ${n(top + 43)} Q ${n(cx)} ${n(top + 40)} ${n(cx + 30)} ${n(top + 43)}" fill="none" stroke="${p.skinShade}" stroke-width="1.3" opacity="0.3"/>`);
    for (const side of [-1, 1]) {
      s.push(`<path d="M ${n(cx + side * (p.noseW + 7))} ${n(p.noseTip + 5)} Q ${n(cx + side * (mw + 8))} ${n(my + 2)} ${n(cx + side * (mw * 0.75))} ${n(my + 9)}" fill="none" stroke="${p.skinShade}" stroke-width="1.5" opacity="0.4"/>`);
    }
  }
  for (const [fx, fy] of p.freckleDots) {
    s.push(`<circle cx="${n(fx)}" cy="${n(fy)}" r="1.4" fill="${p.skinDeep}" opacity="0.45"/>`);
  }
  if (p.stubble) {
    s.push(`<path d="M ${n(cx - rx + 10)} ${n(cy + 56)} C ${n(cx - rx + 34)} ${n(bot - 12)} ${n(cx - p.jawW + 8)} ${n(bot - 1)} ${n(cx)} ${n(bot - 1)} C ${n(cx + p.jawW - 8)} ${n(bot - 1)} ${n(cx + rx - 34)} ${n(bot - 12)} ${n(cx + rx - 10)} ${n(cy + 56)}" fill="none" stroke="${p.skinDeep}" stroke-width="6" opacity="0.18" stroke-linecap="round"/>`);
  }
  s.push(`</g>`);

  // ---- earrings ---------------------------------------------------------------
  if (p.earrings) {
    s.push(`<circle cx="${n(cx - rx - 1)}" cy="${n(cy + p.earR + 3)}" r="2.4" fill="#D9B23A"/>`);
    s.push(`<circle cx="${n(cx + rx + 1)}" cy="${n(cy + p.earR + 3)}" r="2.4" fill="#D9B23A"/>`);
  }

  // ---- hair in front ----------------------------------------------------------
  const sx = (v: number): number => cx + p.partSide * v;
  let front: string;
  if (p.hairStyle === 2) {
    // side sweep: the hairline runs diagonally from the part down across the forehead
    front = `M ${n(cx - rx - 1)} ${n(cy - 40)} C ${n(cx - rx - 3)} ${n(top + 2)} ${n(cx - rx + 28)} ${n(hTop)} ${n(cx)} ${n(hTop)} C ${n(cx + rx - 28)} ${n(hTop)} ${n(cx + rx + 3)} ${n(top + 2)} ${n(cx + rx + 1)} ${n(cy - 40)}`
      + ` C ${n(sx(rx - 1))} ${n(top + 8)} ${n(sx(52))} ${n(top + 12)} ${n(sx(8))} ${n(top + 26)} Q ${n(sx(-34))} ${n(top + 36)} ${n(cx - rx - 1)} ${n(cy - 40)} Z`;
  } else if (fringe) {
    front = `M ${n(cx - rx - 1)} ${n(cy - 40)} C ${n(cx - rx - 3)} ${n(top + 2)} ${n(cx - rx + 28)} ${n(hTop)} ${n(cx)} ${n(hTop)} C ${n(cx + rx - 28)} ${n(hTop)} ${n(cx + rx + 3)} ${n(top + 2)} ${n(cx + rx + 1)} ${n(cy - 40)}`
      + ` C ${n(cx + rx + 1)} ${n(top + 50)} ${n(cx + 42)} ${n(top + 54)} ${n(cx + 24)} ${n(top + 47)} Q ${n(cx + 14)} ${n(top + 60)} ${n(cx + 2)} ${n(top + 48)} Q ${n(cx - 12)} ${n(top + 60)} ${n(cx - 24)} ${n(top + 47)} C ${n(cx - 42)} ${n(top + 54)} ${n(cx - rx - 1)} ${n(top + 50)} ${n(cx - rx - 1)} ${n(cy - 40)} Z`;
  } else {
    front = `M ${n(cx - rx - 1)} ${n(cy - 40)} C ${n(cx - rx - 3)} ${n(top + 2)} ${n(cx - rx + 28)} ${n(hTop)} ${n(cx)} ${n(hTop)} C ${n(cx + rx - 28)} ${n(hTop)} ${n(cx + rx + 3)} ${n(top + 2)} ${n(cx + rx + 1)} ${n(cy - 40)}`
      + ` C ${n(cx + rx + 1)} ${n(top + 20)} ${n(cx + 40)} ${n(hl)} ${n(cx)} ${n(hl)} C ${n(cx - 40)} ${n(hl)} ${n(cx - rx - 1)} ${n(top + 20)} ${n(cx - rx - 1)} ${n(cy - 40)} Z`;
  }
  s.push(`<path d="${front}" fill="${p.hairC}"/>`);

  if (p.coils) {
    const cr = rng(face.seed * 7919 + 3);
    for (let i = 0; i < 6; i += 1) {
      const t = (i + 0.5) / 6;
      const bx = cx + (t - 0.5) * 2 * (rx * 0.96);
      const by = hTop + 6 + Math.pow((t - 0.5) * 2, 2) * 14;
      s.push(`<circle cx="${n(bx)}" cy="${n(by)}" r="${n(11 + cr() * 5)}" fill="${p.hairC}"/>`);
    }
  }
  s.push(`<path d="M ${n(cx - 36)} ${n(hTop + 11)} Q ${n(cx - 14)} ${n(hTop + 3)} ${n(cx + 8)} ${n(hTop + 10)}" fill="none" stroke="${p.hairHi}" stroke-width="2" opacity="0.75" stroke-linecap="round"/>`);
  s.push(`<path d="M ${n(cx + 16)} ${n(hTop + 15)} Q ${n(cx + 34)} ${n(hTop + 9)} ${n(cx + 52)} ${n(hTop + 16)}" fill="none" stroke="${p.hairHi}" stroke-width="1.5" opacity="0.55" stroke-linecap="round"/>`);

  if (face.hairLength === "long") {
    const strandBottom = bot + 62;
    s.push(`<path d="M ${n(cx - rx + 2)} ${n(cy - 50)} C ${n(cx - rx - 14)} ${n(cy + 12)} ${n(cx - rx - 8)} ${n(bot + 2)} ${n(cx - rx + 14)} ${n(strandBottom)} C ${n(cx - rx + 24)} ${n(strandBottom + 2)} ${n(cx - rx + 32)} ${n(strandBottom - 12)} ${n(cx - rx + 30)} ${n(bot + 18)} C ${n(cx - rx + 26)} ${n(cy + 20)} ${n(cx - rx + 20)} ${n(cy - 20)} ${n(cx - rx + 2)} ${n(cy - 50)} Z" fill="${p.hairC}"/>`);
    s.push(`<path d="M ${n(cx + rx - 2)} ${n(cy - 50)} C ${n(cx + rx + 14)} ${n(cy + 12)} ${n(cx + rx + 8)} ${n(bot + 2)} ${n(cx + rx - 14)} ${n(strandBottom)} C ${n(cx + rx - 24)} ${n(strandBottom + 2)} ${n(cx + rx - 32)} ${n(strandBottom - 12)} ${n(cx + rx - 30)} ${n(bot + 18)} C ${n(cx + rx - 26)} ${n(cy + 20)} ${n(cx + rx - 20)} ${n(cy - 20)} ${n(cx + rx - 2)} ${n(cy - 50)} Z" fill="${p.hairC}"/>`);
  }

  const aria = label ? ` role="img" aria-label="${esc(label)}"` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="340" height="400" viewBox="0 0 340 400"${aria}>${s.join("")}</svg>`;
}
