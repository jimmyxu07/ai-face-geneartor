// The face engine's attribute model: the tagged face library, the plain-English
// parser, and the deterministic persona every face is rendered from.
//
// Pure TypeScript — no DOM, no imports — so both tools (the parameter generator
// on the home page and the from-text matcher) run it on the visitor's own
// device, nothing uploaded. The renderer that turns FaceParams into an SVG
// portrait lives in lib/face-svg.ts.

export type Sex = "female" | "male";
export type AgeBand = "0-2" | "3-12" | "13-17" | "18-29" | "30-44" | "45-59" | "60+";
export type Ethnicity = "African" | "East Asian" | "South Asian" | "Latino" | "European" | "Middle Eastern";
export type EyeColor = "brown" | "blue" | "green" | "hazel" | "grey" | "black";
export type HairColor = "black" | "brown" | "blonde" | "red" | "grey" | "white";
export type HairLength = "short" | "medium" | "long";
export type Emotion = "neutral" | "smile" | "serious" | "surprise" | "sad" | "angry";

export type FaceParams = {
  sex: Sex;
  age: AgeBand;
  ethnicity: Ethnicity;
  eyeColor: EyeColor;
  hairColor: HairColor;
  hairLength: HairLength;
  emotion: Emotion;
  seed: number;
};

export const AGE_RANGES: Record<AgeBand, string> = {
  "0-2": "0–2",
  "3-12": "3–12",
  "13-17": "13–17",
  "18-29": "18–29",
  "30-44": "30–44",
  "45-59": "45–59",
  "60+": "60+",
};

export const ETHNICITY_CAPTIONS: Record<Ethnicity, string> = {
  "African": "African",
  "East Asian": "East Asian",
  "South Asian": "South Asian",
  "Latino": "Latino",
  "European": "European",
  "Middle Eastern": "Middle Eastern",
};

export const EMOTION_CAPTIONS: Record<Emotion, string> = {
  "neutral": "neutral",
  "smile": "smiling",
  "serious": "serious",
  "surprise": "surprised",
  "sad": "sad",
  "angry": "angry",
};

/** A face as the caption writes it: "female, 18–29, European, brown hair, green eyes, smiling". */
export function faceCaption(face: FaceParams): string {
  return [
    face.sex,
    AGE_RANGES[face.age],
    ETHNICITY_CAPTIONS[face.ethnicity],
    `${face.hairColor} hair`,
    `${face.eyeColor} eyes`,
    EMOTION_CAPTIONS[face.emotion],
  ].join(", ");
}

// ---- Deterministic randomness ----------------------------------------------

/** A seeded PRNG (mulberry32): the same seed always yields the same face. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickOne<T>(items: readonly T[], t: number): T {
  const i = Math.min(items.length - 1, Math.max(0, Math.floor(t * items.length)));
  return items[i]!;
}

type Weighted<T> = readonly (readonly [T, number])[];

function pickWeighted<T>(items: Weighted<T>, t: number): T {
  let acc = 0;
  for (const [value, weight] of items) {
    acc += weight;
    if (t <= acc) return value;
  }
  return items[items.length - 1]![0];
}

// ---- Colour helpers ---------------------------------------------------------

function channel(hex: string, index: number): number {
  return parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
}

export function mixColor(a: string, b: string, t: number): string {
  const k = Math.min(1, Math.max(0, t));
  const out = [0, 1, 2].map((i) => Math.round(channel(a, i) * (1 - k) + channel(b, i) * k));
  return `#${out.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function shade(hex: string, t: number): string {
  return mixColor(hex, "#000000", t);
}

export function tint(hex: string, t: number): string {
  return mixColor(hex, "#ffffff", t);
}

// ---- Palettes ---------------------------------------------------------------

const SKIN: Record<Ethnicity, readonly string[]> = {
  "European": ["#F2CBA9", "#EDBD95", "#E3AC7E", "#F6D5B7"],
  "East Asian": ["#F1CBA3", "#EABC90", "#E2AF80", "#F5D3AD"],
  "South Asian": ["#D8A271", "#C98E5C", "#B97C4D", "#E1AF82"],
  "African": ["#8E5C3E", "#7B4B30", "#693E26", "#9B6946"],
  "Latino": ["#E0A97B", "#D49B6A", "#C6895B", "#E8BB90"],
  "Middle Eastern": ["#DCA273", "#CF9463", "#C18354", "#E5B286"],
};

const HAIR: Record<HairColor, { c: string; hi: string; lo: string }> = {
  "black": { c: "#241D1A", hi: "#403431", lo: "#14100E" },
  "brown": { c: "#4A3325", hi: "#654730", lo: "#322116" },
  "blonde": { c: "#C79B5F", hi: "#E3C089", lo: "#A57C46" },
  "red": { c: "#A2512E", hi: "#BE6A3F", lo: "#7D3A20" },
  "grey": { c: "#989CA2", hi: "#B8BCC1", lo: "#787C82" },
  "white": { c: "#E8E6E0", hi: "#F8F7F4", lo: "#CBC9C2" },
};

const EYES: Record<EyeColor, string> = {
  "brown": "#5C3A26",
  "blue": "#4E7FA8",
  "green": "#3F7D58",
  "black": "#23262D",
  "hazel": "#8C6A3E",
  "grey": "#7D8A91",
};

const SHIRTS = ["#3B4B54", "#54473F", "#46503F", "#4E4058", "#6E3F3B", "#2F4A56", "#57524A", "#39443C"];
const BACKDROPS = ["#DCE4E8", "#E3E7E2", "#E7E2DA", "#DFE3EA", "#E4E0E6"];

// ---- The persona: a face's seeded geometry ----------------------------------

export type Persona = {
  id: string;
  skin: string; skinShade: string; skinDeep: string; skinLight: string;
  hairC: string; hairHi: string; hairLo: string;
  browC: string; lipC: string; lipDark: string;
  shirt: string; backdrop: string;
  cx: number; faceTop: number; faceBot: number; faceCy: number; rx: number;
  chinY: number; jawW: number;
  eyeY: number; eyeSp: number; eyeRx: number; eyeRy: number; irisR: number;
  browY: number; browT: number;
  noseTip: number; noseW: number; mouthY: number; mouthW: number;
  neckW: number; earR: number; vol: number; hairStyle: number; partSide: number;
  coils: boolean; freckleDots: Array<[number, number]>;
  stubble: boolean; earrings: boolean; crease: boolean; lidHood: boolean;
  wrinkle: 0 | 1 | 2; blush: boolean; receding: boolean;
};

/** The deterministic drawing geometry for one face: same params and seed, same portrait. */
export function persona(face: FaceParams): Persona {
  const r = rng(face.seed * 48271 + 11);
  const child = face.age === "0-2" || face.age === "3-12";
  const senior = face.age === "60+";
  const male = face.sex === "male";
  const adult = face.age === "30-44" || face.age === "45-59";

  const skin = pickOne(SKIN[face.ethnicity], r());
  const hair = HAIR[face.hairColor];
  const faceTop = 76 + r() * 8;
  const rx = (child ? 80 : 88) + r() * 6 - 3;
  const chinY = (child ? 283 : senior ? 297 : adult ? 293 : 289) + r() * 4 - 2;
  const jawW = (male ? 57 : 48) + (child ? -4 : 0) + r() * 5 - 2.5;
  const eyeY = faceTop + (child ? 116 : 105) + r() * 4 - 2;
  const eyeSp = 37 + (child ? 3 : 0) + r() * 3 - 1.5;
  const eyeRx = (child ? 17 : 15.5) + r() * 2;
  const eyeRy = 9.6 + r() * 1.6;
  const browY = eyeY - 14 + r() * 2 - 1;
  const browT = (male ? 4.2 : 3.2) + r() * 0.8;
  const noseTip = eyeY + (child ? 46 : 58) + r() * 4 - 2;
  const noseScale = face.ethnicity === "African" ? 1.25 : face.ethnicity === "East Asian" ? 0.85 : 1;
  const noseW = ((male ? 12.5 : 10.5) + r() * 2 - 1) * noseScale;
  const mouthY = chinY - 27 + r() * 2 - 1;
  const mouthW = (male ? 27 : 31) + r() * 4 - 2;
  const vol = face.hairLength === "short" ? 10 + r() * 5 : face.hairLength === "medium" ? 18 + r() * 7 : 22 + r() * 8;
  const styleT = r();
  const maleShort = male && face.hairLength === "short";
  let hairStyle: number;
  if (maleShort) hairStyle = styleT < 0.55 ? 0 : styleT < 0.85 ? 2 : 1;
  else if (face.hairLength === "long") hairStyle = styleT < 0.3 ? 2 : styleT < 0.5 ? 0 : styleT < 0.8 ? 1 : 3;
  else if (face.hairLength === "medium") hairStyle = styleT < 0.5 ? 0 : styleT < 0.8 ? 2 : 1;
  else hairStyle = styleT < 0.45 ? 0 : styleT < 0.75 ? 1 : 3;
  const partSide = r() < 0.5 ? -1 : 1;
  const freckles = (face.ethnicity === "European" || face.ethnicity === "Latino") && r() < 0.28;
  const stubble = male && (adult || senior) && r() < 0.5;
  const earrings = face.sex === "female" && !child && r() < 0.45;
  const coils = face.ethnicity === "African" || r() < 0.08;
  const shirt = pickOne(SHIRTS, r());
  const backdrop = pickOne(BACKDROPS, r());
  const freckleDots: Array<[number, number]> = [];
  if (freckles) {
    for (let i = 0; i < 7; i += 1) {
      freckleDots.push([170 + (r() * 76 - 38), noseTip - 14 + r() * 12]);
    }
  }
  const hairlineLift = senior && male && r() < 0.7 ? 14 : 0;

  return {
    id: `f${face.seed.toString(36)}`,
    skin,
    skinShade: shade(skin, 0.2),
    skinDeep: shade(skin, 0.36),
    skinLight: tint(skin, 0.38),
    hairC: hair.c,
    hairHi: hair.hi,
    hairLo: hair.lo,
    browC: shade(hair.c, face.hairColor === "black" ? 0 : face.hairColor === "blonde" || face.hairColor === "white" ? 0.12 : 0.22),
    lipC: mixColor(skin, "#9E4A50", male ? 0.34 : 0.5),
    lipDark: mixColor(mixColor(skin, "#9E4A50", male ? 0.34 : 0.5), "#3A1015", 0.3),
    shirt,
    backdrop,
    cx: 170,
    faceTop,
    faceBot: chinY,
    faceCy: (faceTop + chinY) / 2,
    rx,
    chinY,
    jawW,
    eyeY,
    eyeSp,
    eyeRx,
    eyeRy,
    irisR: eyeRx * 0.45,
    browY,
    browT,
    noseTip,
    noseW,
    mouthY,
    mouthW,
    neckW: male ? 28 : 23,
    earR: child ? 13 : senior ? 12.5 : 11.5,
    vol,
    hairStyle,
    partSide,
    coils,
    freckleDots,
    stubble,
    earrings,
    crease: face.ethnicity === "East Asian",
    lidHood: senior,
    wrinkle: senior ? 2 : adult ? 1 : 0,
    blush: face.sex === "female" || child || face.emotion === "smile",
    receding: hairlineLift > 0,
  };
}

// ---- The built-in tagged library --------------------------------------------

const ETHNICITIES: readonly Ethnicity[] = ["African", "East Asian", "South Asian", "Latino", "European", "Middle Eastern"];

function eyeFor(ethnicity: Ethnicity, r: number): EyeColor {
  switch (ethnicity) {
    case "European":
      return pickWeighted<EyeColor>([["brown", 0.38], ["blue", 0.18], ["green", 0.16], ["hazel", 0.13], ["grey", 0.15]], r);
    case "East Asian":
      return pickWeighted<EyeColor>([["brown", 0.82], ["hazel", 0.04], ["grey", 0.08], ["green", 0.03], ["blue", 0.03]], r);
    case "South Asian":
      return pickWeighted<EyeColor>([["brown", 0.8], ["hazel", 0.12], ["green", 0.04], ["grey", 0.03], ["blue", 0.01]], r);
    case "African":
      return pickWeighted<EyeColor>([["brown", 0.85], ["hazel", 0.06], ["green", 0.04], ["grey", 0.03], ["blue", 0.02]], r);
    default:
      return pickWeighted<EyeColor>([["brown", 0.7], ["hazel", 0.12], ["green", 0.08], ["blue", 0.05], ["grey", 0.05]], r);
  }
}

function hairFor(ethnicity: Ethnicity, age: AgeBand, r: number): HairColor {
  if (age === "60+") return pickWeighted<HairColor>([["grey", 0.45], ["white", 0.35], ["brown", 0.12], ["black", 0.08]], r);
  if (age === "45-59") return pickWeighted<HairColor>([["brown", 0.28], ["black", 0.22], ["grey", 0.2], ["white", 0.1], ["blonde", 0.1], ["red", 0.1]], r);
  switch (ethnicity) {
    case "African":
      return pickWeighted<HairColor>([["black", 0.8], ["brown", 0.15], ["red", 0.05]], r);
    case "East Asian":
      return pickWeighted<HairColor>([["black", 0.8], ["brown", 0.18], ["red", 0.02]], r);
    case "South Asian":
      return pickWeighted<HairColor>([["black", 0.72], ["brown", 0.24], ["red", 0.04]], r);
    case "European":
      return pickWeighted<HairColor>([["brown", 0.3], ["blonde", 0.25], ["black", 0.2], ["red", 0.12], ["grey", 0.07], ["white", 0.06]], r);
    default:
      return pickWeighted<HairColor>([["black", 0.5], ["brown", 0.32], ["red", 0.1], ["blonde", 0.08]], r);
  }
}

function lengthFor(sex: Sex, r: number): HairLength {
  return sex === "female"
    ? pickWeighted<HairLength>([["long", 0.52], ["medium", 0.32], ["short", 0.16]], r)
    : pickWeighted<HairLength>([["short", 0.58], ["medium", 0.28], ["long", 0.14]], r);
}

/** One library face: a deterministic person who does not exist, with their attribute tags. */
export function libraryFace(seed: number): FaceParams {
  const r = rng(seed * 1013904223 + 12345);
  const sex: Sex = r() < 0.5 ? "female" : "male";
  const age = pickWeighted<AgeBand>([["0-2", 0.04], ["3-12", 0.07], ["13-17", 0.09], ["18-29", 0.34], ["30-44", 0.24], ["45-59", 0.14], ["60+", 0.08]], r());
  const ethnicity = pickOne(ETHNICITIES, r());
  const eyeColor = eyeFor(ethnicity, r());
  const hairColor = hairFor(ethnicity, age, r());
  const hairLength = lengthFor(sex, r());
  const emotion = pickWeighted<Emotion>([["neutral", 0.3], ["smile", 0.3], ["serious", 0.2], ["surprise", 0.2]], r());
  return { sex, age, ethnicity, eyeColor, hairColor, hairLength, emotion, seed };
}

// ---- The plain-English parser ----------------------------------------------

export type ParsedFace = {
  sex?: Sex;
  age?: AgeBand;
  ethnicity?: Ethnicity;
  eyeColor?: EyeColor;
  hairColor?: HairColor;
  hairLength?: HairLength;
  emotion?: Emotion;
  /** Words the parser could not map to an attribute (kept for honesty, not shown as an error). */
  unknown: string[];
};

const STOP = new Set(["a", "an", "the", "and", "or", "with", "of", "in", "on", "at", "is", "are", "very", "hair", "hairs", "eye", "eyes", "face", "person", "people", "who", "has", "have", "his", "her", "their", "wearing", "looks", "looking", "portrait", "photo", "picture"]);

/** Parse a description like "young woman, black hair, green eyes, smiling" into attribute values. */
export function parseDescription(input: string): ParsedFace {
  const text = input.toLowerCase();
  const words = text.split(/[^a-z0-9-]+/).filter(Boolean);
  const parsed: ParsedFace = { unknown: [] };

  // Hair colour: "black hair", "grey-haired", "brunette", "redhead". The
  // colour is taken from the "… hair" span itself, so "grey hair, brown eyes"
  // cannot read the eyes' colour as the hair's.
  const hairSpan = text.match(/\b(dark[- ]?brown|salt[- ]?and[- ]?pepper|black|brown|blonde|blond|red|ginger|auburn|grey|gray|white|silver)[\s-]*(?:colou?red\s*)?hair(?:ed)?\b/)
    ?? text.match(/\b(dark[- ]?brown|salt[- ]?and[- ]?pepper|black|brown|blonde|blond|red|ginger|auburn|grey|gray|white|silver)[- ]?haired\b/);
  if (hairSpan) {
    const word = hairSpan[1];
    parsed.hairColor =
      word === "blonde" || word === "blond" ? "blonde"
      : word === "red" || word === "ginger" || word === "auburn" ? "red"
      : word === "grey" || word === "gray" || word === "salt-and-pepper" ? "grey"
      : word === "white" || word === "silver" ? "white"
      : word === "dark-brown" ? "brown"
      : word === "black" ? "black" : "brown";
  }
  if (/\bbrunette?s?\b/.test(text)) parsed.hairColor = "brown";
  if (/\bredheads?\b/.test(text)) parsed.hairColor = "red";

  if (/\b(long|short|medium|shoulder[- ]length|shoulder[- ]?length)[\s-]*hair(?:ed)?\b/.test(text) || /\b(long|short|medium)[- ]?haired\b/.test(text)) {
    parsed.hairLength = /\bshort\b/.test(text) ? "short" : /\b(shoulder[- ]?length|medium)\b/.test(text) ? "medium" : "long";
  }
  if (/\bbuzz\s?cut\b|\bcrew\s?cut\b|\bbalding\b|\bshaved\s?head\b/.test(text)) parsed.hairLength = "short";

  // Eyes: the colour is taken from the "… eyes" span itself, so "grey hair,
  // brown eyes" reads brown eyes, not grey ones.
  const eyeSpan = text.match(/\b(brown|blue|green|hazel|grey|gray|amber)[\s-]*(?:colou?red\s*)?eyes?\b/)
    ?? text.match(/\b(brown|blue|green|hazel|grey|gray|amber)[- ]?eyed\b/);
  if (eyeSpan) {
    const word = eyeSpan[1];
    parsed.eyeColor = word === "gray" ? "grey" : word === "amber" ? "hazel" : (word as EyeColor);
  }

  if (/\b(woman|women|girl|girls|lady|ladies|female|gal)\b/.test(text)) parsed.sex = "female";
  if (/\b(man|men|guy|guys|male|gentleman|boy|boys|dude|father|mother|grandmother|grandfather)\b/.test(text)) {
    if (/\b(grandmother|mother|lady|woman|women|girl|girls|female)\b/.test(text)) parsed.sex = "female";
    else parsed.sex = "male";
  }

  if (/\b(baby|babies|infants?|toddler)\b/.test(text)) parsed.age = "0-2";
  if (/\b(child|children|kid|kids)\b/.test(text)) parsed.age = "3-12";
  if (/\b(teen|teens|teenage|teenager|adolescent)\b/.test(text)) parsed.age = "13-17";
  if (/\b(twenties|20s)\b/.test(text)) parsed.age = "18-29";
  if (/\b(thirt(y|ies)|30s)\b/.test(text)) parsed.age = "30-44";
  if (/\b(fort(y|ies)|40s)\b/.test(text)) parsed.age = "30-44";
  if (/\b(fift(y|ies)|50s)\b/.test(text)) parsed.age = "45-59";
  if (/\b(sixt(y|ies)|60s|sevent(y|ies)|70s|eight(y|ies))\b/.test(text)) parsed.age = "60+";
  if (/\bmiddle[- ]aged?\b/.test(text)) parsed.age = "45-59";
  else if (/\b(elderly|older|old|senior|mature|aged)\b/.test(text.replace(/middle[- ]?aged/g, ""))) parsed.age = "60+";
  if (/\byoung\b/.test(text) && parsed.age === undefined) parsed.age = "18-29";
  if (parsed.age === undefined && /\b(girl|boys?)\b/.test(text)) parsed.age = "18-29";

  if (/\b(east[- ]?asian|asian|chinese|japanese|korean|vietnamese)\b/.test(text)) parsed.ethnicity = "East Asian";
  if (/\b(south[- ]?asian|indian|pakistani|sri[- ]?lankan)\b/.test(text)) parsed.ethnicity = "South Asian";
  if (/\b(african|africa)\b/.test(text)) parsed.ethnicity = "African";
  if (/\b(latina?|latino|hispanic)\b/.test(text)) parsed.ethnicity = "Latino";
  if (/\b(european|caucasian)\b/.test(text)) parsed.ethnicity = "European";
  if (/\b(middle[- ]?eastern|arab|persian|turkish)\b/.test(text)) parsed.ethnicity = "Middle Eastern";

  if (/\bsmil|smiling|happy|cheerful|laughing|joyful|joyous|beaming|grinning|grin\b/.test(text)) parsed.emotion = "smile";
  else if (/\b(serious|stern|grim|frowning|sombre|somber|deadpan|grave)\b/.test(text)) parsed.emotion = "serious";
  else if (/\b(neutral|calm|expressionless|poker[- ]faced?|serene|relaxed)\b/.test(text)) parsed.emotion = "neutral";
  else if (/\b(surpris|shocked|astonish|amazed|startled|wide[- ]?eyed|open[- ]?mouthed)\b/.test(text)) parsed.emotion = "surprise";

  // The parser's whole vocabulary: a word it mapped to an attribute is never
  // reported as unused, so the readout only names words it truly could not use.
  const used = /(hair|haire?d|eyes?|eyed|smil|laugh|happy|cheerful|joyful|joyous|beaming|grin|serious|stern|grim|frown|sombre|somber|deadpan|grave|neutral|calm|expressionless|poker|serene|relaxed|surpris|shock|astonish|amazed|startled|wide|mouth|woman|women|girl|girls|lady|ladies|female|gal|man|men|guy|guys|male|gentleman|boy|boys|dude|father|mother|grandmother|grandfather|child|children|kid|kids|toddler|teen|teenage|teenager|adolescent|young|old|older|elderly|senior|mature|aged|middle|twenties|thirties|forties|fifties|brown|blue|green|hazel|grey|gray|amber|black|dark|blonde|blond|red|ginger|auburn|white|silver|salt|pepper|brunette|redhead|long|short|medium|shoulder|length|buzz|crew|cut|balding|shaved|head|east|asian|chinese|japanese|korean|vietnamese|south|indian|pakistani|sri|lankan|african|africa|latin|latina|latino|hispanic|european|caucasian|arab|persian|turkish|colou?red)/;
  for (const word of words) {
    if (word.length < 3 || STOP.has(word) || used.test(word)) continue;
    parsed.unknown.push(word);
  }
  return parsed;
}

export function hasAttributes(parsed: ParsedFace): boolean {
  return parsed.sex !== undefined || parsed.age !== undefined || parsed.ethnicity !== undefined
    || parsed.eyeColor !== undefined || parsed.hairColor !== undefined || parsed.hairLength !== undefined
    || parsed.emotion !== undefined;
}

// ---- Matching a description against the library -----------------------------

const LIBRARY_SIZE = 640;

/**
 * The closest matching library faces for a parsed description: every library
 * face is scored against the attributes the description gave, and the best
 * seeds win. With no attributes at all, the library's first faces are shown.
 */
export function matchLibrary(parsed: ParsedFace, count = 6): FaceParams[] {
  const scored: Array<{ face: FaceParams; score: number }> = [];
  for (let seed = 1; seed <= LIBRARY_SIZE; seed += 1) {
    const face = libraryFace(seed);
    let score = 0;
    if (parsed.sex !== undefined) score += face.sex === parsed.sex ? 2 : -3;
    if (parsed.age !== undefined) score += face.age === parsed.age ? 2 : -2;
    if (parsed.ethnicity !== undefined) score += face.ethnicity === parsed.ethnicity ? 2 : -1;
    if (parsed.eyeColor !== undefined) score += face.eyeColor === parsed.eyeColor ? 2 : -2;
    if (parsed.hairColor !== undefined) score += face.hairColor === parsed.hairColor ? 2 : -2;
    if (parsed.hairLength !== undefined) score += face.hairLength === parsed.hairLength ? 1.5 : -1;
    if (parsed.emotion !== undefined) score += face.emotion === parsed.emotion ? 2 : -1;
    scored.push({ face, score });
  }
  scored.sort((a, b) => (b.score - a.score) || (a.face.seed - b.face.seed));
  return scored.slice(0, count).map((entry) => entry.face);
}

/** The readout's attribute words, in the caption's order, for the attributes a description gave. */
export function parsedCaption(parsed: ParsedFace): string {
  const parts: string[] = [];
  if (parsed.sex) parts.push(parsed.sex);
  if (parsed.age) parts.push(AGE_RANGES[parsed.age]);
  if (parsed.ethnicity) parts.push(ETHNICITY_CAPTIONS[parsed.ethnicity]);
  if (parsed.hairColor) parts.push(`${parsed.hairColor} hair`);
  if (parsed.hairLength) parts.push(`${parsed.hairLength} hair`);
  if (parsed.eyeColor) parts.push(`${parsed.eyeColor} eyes`);
  if (parsed.emotion) parts.push(EMOTION_CAPTIONS[parsed.emotion]);
  return parts.join(", ");
}
