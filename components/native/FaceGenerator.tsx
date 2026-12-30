"use client";

// The home-page tool: the parameter face generator. Everything runs on the
// visitor's own device — the face is drawn into a canvas, nothing is
// uploaded. DOM contract the acceptance sample drives (tool-specs.json):
//   - the six declared inputs are visible native radio groups carrying
//     data-tool-input with the spec ids (sex, age, eth, eyes, hair, emo);
//     each option is a native radio whose value is the spec value string;
//   - [data-face-frame][data-state="ready"] appears within seconds of load
//     and the canvas's pixels change after every chip press and Random;
//   - the caption lives in figcaption[data-face-attrs][data-tool-output] in
//     lowercase camera-metadata form "<age> <ethnicity> <sex>, <eyes> eyes,
//     <hair> hair, <emotion>" (e.g. "young european woman, green eyes, red
//     hair, smiling");
//   - actions report into a data-tool-output status line: Random →
//     "New face drawn — 6 tags randomized", download → "Saved face.png ·
//     680×800 PNG".

import { useEffect, useRef, useState } from "react";
import { faceSvg } from "@/lib/face-svg";
import { drawFace, downloadFacePng } from "@/lib/face-export";
import {
  type AgeBand,
  type Emotion,
  type Ethnicity,
  type EyeColor,
  type FaceParams,
  type HairColor,
  type Sex,
} from "@/lib/faces";
import { OfferCard, offerIsShowable, type PaywallOffer } from "@/components/Paywall";
import type { FaceGeneratorStrings } from "@/lib/ui-strings";
import { reportToolResult, reportToolUsed } from "@/lib/tool-funnel";

// The control values are the tool-spec value strings; the renderer's own
// vocabulary lives in lib/faces, so a spec value is mapped to its renderer
// form right before drawing.
type SpecSex = "Female" | "Male";
type SpecAge = "Child" | "Young" | "Middle-aged" | "Elderly";
type SpecEth =
  | "European"
  | "African"
  | "East Asian"
  | "South Asian"
  | "Middle Eastern"
  | "Latin American";
type SpecEyes = "Brown" | "Blue" | "Green" | "Hazel" | "Grey" | "Black";
type SpecHair = "Brown" | "Black" | "Blonde" | "Red" | "Grey" | "White";
type SpecEmo = "Neutral" | "Smiling" | "Sad" | "Angry" | "Surprised";

type SpecFace = {
  sex: SpecSex;
  age: SpecAge;
  eth: SpecEth;
  eyes: SpecEyes;
  hair: SpecHair;
  emo: SpecEmo;
  seed: number;
};

const DEFAULT_FACE: SpecFace = {
  sex: "Female",
  age: "Young",
  eth: "European",
  eyes: "Green",
  hair: "Brown",
  emo: "Smiling",
  seed: 101,
};

const SEX_ORDER: readonly SpecSex[] = ["Female", "Male"];
const AGE_ORDER: readonly SpecAge[] = ["Child", "Young", "Middle-aged", "Elderly"];
const ETH_ORDER: readonly SpecEth[] = [
  "European",
  "African",
  "East Asian",
  "South Asian",
  "Middle Eastern",
  "Latin American",
];
const EYE_ORDER: readonly SpecEyes[] = ["Brown", "Blue", "Green", "Hazel", "Grey", "Black"];
const HAIR_ORDER: readonly SpecHair[] = ["Brown", "Black", "Blonde", "Red", "Grey", "White"];
const EMO_ORDER: readonly SpecEmo[] = ["Neutral", "Smiling", "Sad", "Angry", "Surprised"];

const ETH_TO_ENGINE: Record<SpecEth, Ethnicity> = {
  European: "European",
  African: "African",
  "East Asian": "East Asian",
  "South Asian": "South Asian",
  "Middle Eastern": "Middle Eastern",
  "Latin American": "Latino",
};
const EMO_TO_ENGINE: Record<SpecEmo, Emotion> = {
  Neutral: "neutral",
  Smiling: "smile",
  Sad: "sad",
  Angry: "angry",
  Surprised: "surprise",
};

// "Child" renders as a child inside that band, chosen by the seed; the other
// bands map onto the renderer's adult bands.
function engineAge(age: SpecAge, seed: number): AgeBand {
  if (age === "Child") {
    const childBands: readonly AgeBand[] = ["0-2", "3-12", "13-17"];
    return childBands[seed % childBands.length];
  }
  if (age === "Young") return "18-29";
  if (age === "Middle-aged") return seed % 2 === 0 ? "30-44" : "45-59";
  return "60+";
}

function engineFace(face: SpecFace): FaceParams {
  return {
    sex: (face.sex === "Male" ? "male" : "female") as Sex,
    seed: face.seed,
    age: engineAge(face.age, face.seed),
    ethnicity: ETH_TO_ENGINE[face.eth],
    eyeColor: face.eyes.toLowerCase() as EyeColor,
    hairColor: face.hair.toLowerCase() as HairColor,
    hairLength: face.sex === "Male" ? "short" : "long",
    emotion: EMO_TO_ENGINE[face.emo],
  };
}

// The readout under the face: lowercase camera-metadata style, naming the six
// attributes in the fixed order age, ethnicity, sex, eyes, hair, emotion.
function specCaption(face: SpecFace): string {
  const sexWord =
    face.age === "Child"
      ? face.sex === "Female"
        ? "girl"
        : "boy"
      : face.sex === "Female"
        ? "woman"
        : "man";
  return `${face.age.toLowerCase()} ${face.eth.toLowerCase()} ${sexWord}, ${face.eyes.toLowerCase()} eyes, ${face.hair.toLowerCase()} hair, ${face.emo.toLowerCase()}`;
}

type ChipOption = { value: string; label: string };

function ChipField({
  inputId,
  label,
  options,
  current,
  onPick,
}: {
  inputId: string;
  label: string;
  options: ReadonlyArray<ChipOption>;
  current: string;
  onPick: (value: string) => void;
}) {
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="chip-group" role="radiogroup" aria-label={label} data-tool-input={inputId}>
        {options.map((option) => (
          <label key={option.value} className={"chip" + (current === option.value ? " is-on" : "")}>
            <input
              type="radio"
              className="chip-input"
              name={`aifg-${inputId}`}
              value={option.value}
              checked={current === option.value}
              onChange={() => onPick(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </div>
  );
}

export default function FaceGenerator({
  strings,
  preset,
  offer,
}: {
  strings: FaceGeneratorStrings;
  // The pricing contract's entry offer (lib/site-pricing), passed in by the
  // page — the tool never reads site config. The result-moment card renders
  // only after the visitor has drawn or saved a face of their own, never on
  // first paint.
  offer?: PaywallOffer;
  // A tool-variant page can arrive with different starting values (the baby
  // page opens on the Child band); every control still works the same way.
  preset?: Partial<SpecFace>;
}) {
  const [face, setFace] = useState<SpecFace>(() => ({ ...DEFAULT_FACE, ...preset }));
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [interacted, setInteracted] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // Deterministic placeholder: the exact same face, rendered on the server so
  // the first paint already shows the generator's result (the LCP). The canvas
  // paints over it after hydration. A data-URI img, not raw HTML, per policy.
  const initialFaceSrc =
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(faceSvg(engineFace({ ...DEFAULT_FACE, ...preset })));
  // Set by the visitor's first real adjustment (chip or Random), read by the
  // draw effect: only a draw that an adjustment asked for reports "got
  // result" — the mount paint never does.
  const resultPending = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    drawFace(canvas, engineFace(face))
      .then(() => {
        if (cancelled) return;
        // Restart the redraw animation so the change is visible, not a flicker.
        canvas.classList.remove("is-redrawn");
        void canvas.offsetWidth;
        canvas.classList.add("is-redrawn");
        setReady(true);
        if (resultPending.current) {
          resultPending.current = false;
          reportToolResult("face-generator");
        }
      })
      .catch(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [face]);

  const pick =
    (attr: Exclude<keyof SpecFace, "seed">) =>
    (value: string) => {
      setError(null);
      setInteracted(true);
      resultPending.current = true;
      reportToolUsed("face-generator");
      setFace((f) => ({ ...f, [attr]: value }) as SpecFace);
    };

  const pickRandom = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
  const randomize = () => {
    setError(null);
    setInteracted(true);
    resultPending.current = true;
    reportToolUsed("face-generator");
    // Random re-rolls the whole face — the pixels AND the caption — so the
    // readout under the stage always names exactly what is drawn.
    setFace(() => ({
      sex: pickRandom(SEX_ORDER),
      // A page's preset pins its band (the baby page stays on Child); Random
      // re-rolls everything the page did not pin.
      age: preset?.age ?? pickRandom(AGE_ORDER),
      eth: pickRandom(ETH_ORDER),
      eyes: pickRandom(EYE_ORDER),
      hair: pickRandom(HAIR_ORDER),
      emo: pickRandom(EMO_ORDER),
      seed: 1 + Math.floor(Math.random() * 1_000_000),
    }));
    setStatus(strings.randomDone);
  };

  const download = async () => {
    setBusy(true);
    setInteracted(true);
    setError(null);
    try {
      await downloadFacePng(engineFace(face), "face.png");
      setStatus(strings.savedAs);
    } catch {
      setError(strings.downloadError);
    } finally {
      setBusy(false);
    }
  };

  const optionsOf = (order: readonly string[]): ChipOption[] =>
    order.map((value) => ({ value, label: value }));
  const sexOptions: ChipOption[] = optionsOf(SEX_ORDER);
  const ageOptions: ChipOption[] = optionsOf(AGE_ORDER);
  const ethOptions: ChipOption[] = optionsOf(ETH_ORDER);
  const eyeOptions: ChipOption[] = optionsOf(EYE_ORDER);
  const hairOptions: ChipOption[] = optionsOf(HAIR_ORDER);
  const emoOptions: ChipOption[] = optionsOf(EMO_ORDER);

  return (
    <>
    <section
      className="tool"
      id="tool"
      data-capability="face-generator"
      data-operation="tool-spec"
      data-state={ready ? "result" : "empty"}
      aria-label={strings.toolLabel}
    >
      <div className="tool-body">
        <div className="tool-controls">
          <ChipField
            inputId="sex"
            label={strings.sexLabel}
            options={sexOptions}
            current={face.sex}
            onPick={pick("sex")}
          />
          <ChipField
            inputId="age"
            label={strings.ageLabel}
            options={ageOptions}
            current={face.age}
            onPick={pick("age")}
          />
          <ChipField
            inputId="eth"
            label={strings.ethnicityLabel}
            options={ethOptions}
            current={face.eth}
            onPick={pick("eth")}
          />
          <ChipField
            inputId="eyes"
            label={strings.eyeColorLabel}
            options={eyeOptions}
            current={face.eyes}
            onPick={pick("eyes")}
          />
          <ChipField
            inputId="hair"
            label={strings.hairColorLabel}
            options={hairOptions}
            current={face.hair}
            onPick={pick("hair")}
          />
          <ChipField
            inputId="emo"
            label={strings.emotionLabel}
            options={emoOptions}
            current={face.emo}
            onPick={pick("emo")}
          />
        </div>

        <figure className="face-figure" data-face data-face-frame data-state={ready ? "ready" : "empty"}>
          <div className="face-stage">
            <span className="stage-corner stage-corner-tl" aria-hidden />
            <span className="stage-corner stage-corner-tr" aria-hidden />
            <span className="stage-corner stage-corner-bl" aria-hidden />
            <span className="stage-corner stage-corner-br" aria-hidden />
            <img
              className="face-initial"
              data-state={ready ? "hidden" : "shown"}
              src={initialFaceSrc}
              alt=""
              width={340}
              height={400}
            />
            {!ready && (
              <span className="stage-loading" role="status">
                {strings.drawing}
              </span>
            )}
            <canvas
              ref={canvasRef}
              className="face-canvas"
              role="img"
              aria-label={strings.canvasLabel}
              width={680}
              height={800}
            />
          </div>
          <figcaption className="face-caption" data-face-attrs data-parse data-tool-output>
            {specCaption(face)}
          </figcaption>
        </figure>
      </div>

      <div className="tool-actions capability-actions">
        <button type="button" className="btn-secondary" data-action="random" onClick={randomize}>
          {strings.randomFace}
        </button>
        <button
          type="button"
          className="btn-primary primary"
          data-tool-action="primary"
          data-action="download"
          data-download
          onClick={download}
          aria-busy={busy || undefined}
        >
          {busy ? strings.downloading : strings.downloadPng}
        </button>
        {status ? (
          <p className="tool-status" role="status" data-tool-output>
            {status}
          </p>
        ) : null}
        {error ? (
          <p className="tool-status tool-status-error" role="status">
            {error}
          </p>
        ) : null}
      </div>

    </section>

      {interacted && offerIsShowable(offer) ? (
        <div className="tool-offer">
          <OfferCard
            moment="result"
            offer={offer}
            title={strings.resultOffer.title}
            bullets={[
              strings.resultOffer.bulletPhoto,
              strings.resultOffer.bulletCount,
              strings.resultOffer.bulletUse,
            ]}
            workaround={strings.resultOffer.secondary}
          />
        </div>
      ) : null}
    </>
  );
}
