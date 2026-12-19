// lib/ui-strings.ts — every word the site's own code writes for a visitor
// (tool labels, states, errors, aria-labels, the chrome's words) comes from
// here by key. Pages call uiStringsFor(config.language) and pass the strings
// to client components as props; client components never import site config.

import type {
  Ethnicity,
  EyeColor,
  HairColor,
  HairLength,
  Sex,
} from "./faces";

// The generator's control values follow the tool spec exactly (lowercase slugs,
// consolidated age bands); the renderer's own vocabulary lives in lib/faces.
export type GeneratorAge = "0-17" | "18-29" | "30-44" | "45-59" | "60-plus";
export type GeneratorEmotion = "neutral" | "smiling" | "sad" | "surprised" | "angry";

export type ChromeStrings = {
  skipToContent: string;
  navLabel: string;
  menu: string;
  closeMenu: string;
  contact: string;
  headerCta: string;
  home: string;
  smallprint: string;
};

export type ContactStrings = {
  formLabel: string;
  emailLabel: string;
  emailHint: string;
  topicLabel: string;
  topicPlaceholder: string;
  topicOptions: { face: string; option: string; billing: string; privacy: string };
  messageLabel: string;
  send: string;
  sending: string;
  sent: string;
  error: string;
  errEmail: string;
  errTopic: string;
  errMessage: string;
};

export type BillingStrings = {
  monthly: string;
  yearly: string;
  popularBadge: string;
  freeCta: string;
  comingSoon: string;
  faqTitle: string;
  checkedLine: string;
  manageLine: string;
  manageLink: string;
};

export type FaceGeneratorStrings = {
  toolLabel: string;
  canvasLabel: string;
  sexLabel: string;
  ageLabel: string;
  ethnicityLabel: string;
  eyeColorLabel: string;
  hairColorLabel: string;
  hairLengthLabel: string;
  emotionLabel: string;
  moreOptions: string;
  randomDone: string;
  savedAs: string;
  randomFace: string;
  downloadPng: string;
  downloading: string;
  downloadError: string;
  sex: Record<Sex, string>;
  ageBands: Record<GeneratorAge, string>;
  ethnicity: Record<Ethnicity, string>;
  eyeColor: Record<EyeColor, string>;
  hairColor: Record<HairColor, string>;
  hairLength: Record<HairLength, string>;
  emotion: Record<GeneratorEmotion, string>;
};

export type FaceFromTextStrings = {
  toolLabel: string;
  inputLabel: string;
  placeholder: string;
  match: string;
  matching: string;
  canvasLabel: string;
  matchesHeading: string;
  parsedReadout: string;
  closestMatch: string;
  partialReadout: string;
  noMatch: string;
  inputError: string;
  download: string;
  downloading: string;
  partialIntro: string;
  closestLine: string;
  idleHint: string;
  downloadError: string;
  examplesLabel: string;
  examples: readonly string[];
  sexLabel: string;
  sex: Record<Sex, string>;
  castLabels: { who: string; ageBand: string; ethnicity: string; hair: string; eyes: string; expression: string };
  castCaption: string;
};

export type UiStrings = {
  language: string;
  chrome: ChromeStrings;
  face: FaceGeneratorStrings;
  fromText: FaceFromTextStrings;
  contact: ContactStrings;
  billing: BillingStrings;
  paid: PaidStrings;
};

export type PaidStrings = {
  /** Tier id → display name, as the pricing contract writes them. */
  planNames: Record<string, string>;
  confirmed: (planName: string) => string;
  failed: string;
  dismiss: string;
};

const en: UiStrings = {
  language: "en",
  chrome: {
    skipToContent: "Skip to content",
    navLabel: "Site navigation",
    menu: "Menu",
    closeMenu: "Close menu",
    contact: "Contact",
    headerCta: "Generate a face",
    home: "AI Face Geneartor home",
    smallprint: "Every face on this site shows a person who does not exist.",
  },
  face: {
    toolLabel: "AI face generator",
    canvasLabel: "Generated face preview",
    sexLabel: "Sex",
    ageLabel: "Age",
    ethnicityLabel: "Ethnicity",
    eyeColorLabel: "Eye color",
    hairColorLabel: "Hair color",
    hairLengthLabel: "Hair length",
    emotionLabel: "Emotion",
    moreOptions: "More options",
    randomDone: "New face drawn — 6 tags randomized.",
    savedAs: "Saved face.png · 680×800 PNG.",
    randomFace: "Random face",
    downloadPng: "Download PNG",
    downloading: "Preparing PNG…",
    downloadError: "The download failed in this browser. Try again, or use a different browser.",
    sex: { female: "Female", male: "Male" },
    ageBands: {
      "0-17": "0–17",
      "18-29": "18–29",
      "30-44": "30–44",
      "45-59": "45–59",
      "60-plus": "60+",
    },
    ethnicity: {
      "African": "African",
      "East Asian": "East Asian",
      "South Asian": "South Asian",
      "Latino": "Latino",
      "European": "European",
      "Middle Eastern": "Middle Eastern",
    },
    eyeColor: {
      "brown": "Brown",
      "blue": "Blue",
      "green": "Green",
      "hazel": "Hazel",
      "black": "Black",
      "grey": "Grey",
    },
    hairColor: {
      "black": "Black",
      "brown": "Brown",
      "blonde": "Blonde",
      "red": "Red",
      "grey": "Grey",
      "white": "White",
    },
    hairLength: {
      "short": "Short",
      "medium": "Medium",
      "long": "Long",
    },
    emotion: {
      "neutral": "Neutral",
      "smiling": "Smiling",
      "surprised": "Surprised",
      "sad": "Sad",
      "angry": "Angry",
    },
  },
  fromText: {
    toolLabel: "AI face generator from text",
    inputLabel: "Describe the face",
    placeholder: "young woman, black hair, green eyes, smiling",
    match: "Find matching faces",
    matching: "Searching the library…",
    canvasLabel: "Generated face preview",
    matchesHeading: "Closest matches in the library",
    parsedReadout: "Matched on",
    closestMatch: "closest match",
    partialReadout: "Words not used",
    noMatch: "No face in the library matches that description yet. Try fewer or simpler attributes — for example “young woman, black hair, green eyes, smiling”.",
    inputError: "Describe the face in a few words first, then press Find matching faces.",
    download: "Download PNG",
    downloading: "Preparing PNG…",
    partialIntro: "Could not read a face from that description — showing the closest faces in the library instead.",
    closestLine: "The faces below are the closest matches in the tagged library.",
    idleHint: "Describe the face above, then press Find matching faces — the closest library faces appear here.",
    downloadError: "The download failed in this browser. Try again, or use a different browser.",
    examplesLabel: "Try a description",
    examples: [
      "young woman, black hair, green eyes, smiling",
      "Middle-aged man, grey hair, brown eyes",
      "older man, grey hair, serious",
      "child, brown hair, surprised",
    ],
    sexLabel: "Sex",
    sex: { female: "Female", male: "Male" },
    castLabels: {
      who: "Who",
      ageBand: "Age band",
      ethnicity: "Ethnicity",
      hair: "Hair",
      eyes: "Eyes",
      expression: "Expression",
    },
    castCaption:
      "How the parser reads the first example: each attribute becomes a tag the library is built on, and the closest matches share every tag.",
  },
  contact: {
    formLabel: "Send a message",
    emailLabel: "Your email",
    emailHint: "We reply to this address.",
    topicLabel: "Topic",
    topicPlaceholder: "Pick a topic",
    topicOptions: {
      face: "A face that looks wrong",
      option: "A missing option",
      billing: "Billing or a render pack",
      privacy: "Privacy or deletion",
    },
    messageLabel: "Your message",
    send: "Send message",
    sending: "Sending…",
    sent: "Message sent — we reply within two working days.",
    error: "The message could not be stored. Please try again in a moment.",
    errEmail: "Add your reply address.",
    errTopic: "Pick a topic.",
    errMessage: "Write your message.",
  },
  billing: {
    monthly: "Monthly",
    yearly: "Yearly",
    popularBadge: "Most popular",
    freeCta: "Use the free face generator",
    comingSoon: "Coming soon",
    faqTitle: "Billing questions",
    checkedLine: "Prices last checked",
    manageLine: "Already on a paid plan?",
    manageLink: "Manage or cancel your plan",
  },
  paid: {
    planNames: {
      free: "Free",
      pro: "Pro",
      "pro-annual": "Pro yearly",
      studio: "Studio",
      "studio-annual": "Studio yearly",
      "pack-50": "50-render pack",
      "pack-200": "200-render pack",
    },
    confirmed: (planName) => `Payment confirmed — ${planName} is active.`,
    failed:
      "The payment did not go through. Nothing was charged — you can start checkout again on the pricing page.",
    dismiss: "Dismiss",
  },
};

const tables: Record<string, UiStrings> = { en };

export function uiStringsFor(language: string): UiStrings {
  return tables[language] ?? en;
}
