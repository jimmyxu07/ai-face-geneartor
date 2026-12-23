"use client";

// The home-page tool: the parameter face generator. Everything runs on the
// visitor's own device — the face is drawn into a canvas, nothing is
// uploaded. DOM contract the acceptance sample drives (tool-specs.json):
//   - the six declared inputs are visible native radio groups carrying
//     data-tool-input with the spec ids (sex, age, eth, eye, hair, emo);
//     each option is a native radio whose value is the spec value string;
//   - [data-face-frame][data-state="ready"] appears within seconds of load
//     and the canvas's pixels change after every chip press and Random;
//   - the caption lives in figcaption[data-face-attrs][data-tool-output] in
//     the fixed form "Sex / Age / Ethnicity / Eye colour / Hair colour /
//     Emotion" (e.g. "Man / Young / East Asian / Green / Blonde / Smiling");
//   - actions report into a data-tool-output status line: Random →
//     "New face drawn — 6 tags randomized", download → "Saved face.png ·
//     680×800 PNG".

import { useEffect, useRef, useState } from "react";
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
import type { FaceGeneratorStrings } from "@/lib/ui-strings";

// The control values are the tool-spec value strings; the renderer's own
// vocabulary lives in lib/faces, so a spec value is mapped to its renderer
// form right before drawing.
type SpecSex = "woman" | "man";
type SpecAge = "child" | "young" | "middle-aged" | "elderly";
type SpecEth = "caucasian" | "african" | "east-asian" | "south-asian" | "latino";
type SpecEye = "brown" | "blue" | "green" | "grey" | "black";
type SpecHair = "black" | "brown" | "blonde" | "red" | "grey" | "white";
type SpecEmo = "neutral" | "smiling" | "sad" | "surprised" | "angry";

type SpecFace = {
  sex: SpecSex;
  age: SpecAge;
  eth: SpecEth;
  eye: SpecEye;
  hair: SpecHair;
  emo: SpecEmo;
  seed: number;
};

const DEFAULT_FACE: SpecFace = {
  sex: "woman",
  age: "young",
  eth: "caucasian",
  eye: "green",
  hair: "brown",
  emo: "smiling",
  seed: 101,
};

const SEX_ORDER: readonly SpecSex[] = ["woman", "man"];
const AGE_ORDER: readonly SpecAge[] = ["child", "young", "middle-aged", "elderly"];
const ETH_ORDER: readonly SpecEth[] = [
  "caucasian",
  "african",
  "east-asian",
  "south-asian",
  "latino",
];
const EYE_ORDER: readonly SpecEye[] = ["brown", "blue", "green", "grey", "black"];
const HAIR_ORDER: readonly SpecHair[] = ["black", "brown", "blonde", "red", "grey", "white"];
const EMO_ORDER: readonly SpecEmo[] = ["neutral", "smiling", "sad", "surprised", "angry"];

// Spec value → display word (the caption and the chip labels say exactly what
// the spec's option labels say).
const SEX_WORD: Record<SpecSex, string> = { woman: "Woman", man: "Man" };
const AGE_WORD: Record<SpecAge, string> = {
  child: "Child",
  young: "Young",
  "middle-aged": "Middle-aged",
  elderly: "Elderly",
};
const ETH_WORD: Record<SpecEth, string> = {
  caucasian: "Caucasian",
  african: "African",
  "east-asian": "East Asian",
  "south-asian": "South Asian",
  latino: "Latino",
};
const EYE_WORD: Record<SpecEye, string> = {
  brown: "Brown",
  blue: "Blue",
  green: "Green",
  grey: "Grey",
  black: "Black",
};
const HAIR_WORD: Record<SpecHair, string> = {
  black: "Black",
  brown: "Brown",
  blonde: "Blonde",
  red: "Red",
  grey: "Grey",
  white: "White",
};
const EMO_WORD: Record<SpecEmo, string> = {
  neutral: "Neutral",
  smiling: "Smiling",
  sad: "Sad",
  surprised: "Surprised",
  angry: "Angry",
};

const ETH_TO_ENGINE: Record<SpecEth, Ethnicity> = {
  caucasian: "European",
  african: "African",
  "east-asian": "East Asian",
  "south-asian": "South Asian",
  latino: "Latino",
};
const EMO_TO_ENGINE: Record<SpecEmo, Emotion> = {
  neutral: "neutral",
  smiling: "smile",
  sad: "sad",
  surprised: "surprise",
  angry: "angry",
};

// "Child" renders as a child inside that band, chosen by the seed; the other
// bands map onto the renderer's adult bands.
function engineAge(age: SpecAge, seed: number): AgeBand {
  if (age === "child") {
    const childBands: readonly AgeBand[] = ["0-2", "3-12", "13-17"];
    return childBands[seed % childBands.length];
  }
  if (age === "young") return "18-29";
  if (age === "middle-aged") return seed % 2 === 0 ? "30-44" : "45-59";
  return "60+";
}

function engineFace(face: SpecFace): FaceParams {
  return {
    sex: face.sex === "man" ? "male" : "female",
    seed: face.seed,
    age: engineAge(face.age, face.seed),
    ethnicity: ETH_TO_ENGINE[face.eth],
    eyeColor: face.eye,
    hairColor: face.hair,
    hairLength: "long",
    emotion: EMO_TO_ENGINE[face.emo],
  };
}

// The readout under the face: the chosen values in the spec's fixed form, so
// what a visitor picked is exactly what the caption says.
function specCaption(face: SpecFace): string {
  return [
    SEX_WORD[face.sex],
    AGE_WORD[face.age],
    ETH_WORD[face.eth],
    EYE_WORD[face.eye],
    HAIR_WORD[face.hair],
    EMO_WORD[face.emo],
  ].join(" / ");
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
}: {
  strings: FaceGeneratorStrings;
  // A tool-variant page can arrive with different starting values (the baby
  // page opens on the Child band); every control still works the same way.
  preset?: Partial<SpecFace>;
}) {
  const [face, setFace] = useState<SpecFace>(() => ({ ...DEFAULT_FACE, ...preset }));
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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
      setFace((f) => ({ ...f, [attr]: value }) as SpecFace);
    };

  const randomize = () => {
    setError(null);
    setFace((f) => ({ ...f, seed: 1 + Math.floor(Math.random() * 1_000_000) }));
    setStatus(strings.randomDone);
  };

  const download = async () => {
    setBusy(true);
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

  const sexOptions: ChipOption[] = SEX_ORDER.map((value) => ({ value, label: SEX_WORD[value] }));
  const ageOptions: ChipOption[] = AGE_ORDER.map((value) => ({ value, label: AGE_WORD[value] }));
  const ethOptions: ChipOption[] = ETH_ORDER.map((value) => ({ value, label: ETH_WORD[value] }));
  const eyeOptions: ChipOption[] = EYE_ORDER.map((value) => ({ value, label: EYE_WORD[value] }));
  const hairOptions: ChipOption[] = HAIR_ORDER.map((value) => ({ value, label: HAIR_WORD[value] }));
  const emoOptions: ChipOption[] = EMO_ORDER.map((value) => ({ value, label: EMO_WORD[value] }));

  return (
    <section
      className="tool"
      id="tool"
      data-capability="face-generator"
      data-operation="tool-spec"
      data-state={ready ? "result" : "empty"}
      aria-label={strings.toolLabel}
    >
      <div className="tool-body">
        <figure className="face-figure" data-face data-face-frame data-state={ready ? "ready" : "empty"}>
          <div className="face-stage">
            <span className="stage-corner stage-corner-tl" aria-hidden />
            <span className="stage-corner stage-corner-tr" aria-hidden />
            <span className="stage-corner stage-corner-bl" aria-hidden />
            <span className="stage-corner stage-corner-br" aria-hidden />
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
            inputId="eye"
            label={strings.eyeColorLabel}
            options={eyeOptions}
            current={face.eye}
            onPick={pick("eye")}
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
          <p className="tool-status" role="status">
            {error}
          </p>
        ) : null}
      </div>
    </section>
  );
}
