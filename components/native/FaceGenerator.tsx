"use client";

// The home-page tool: the parameter face generator. Everything runs on the
// visitor's own device — the face is drawn into a canvas, nothing is
// uploaded. DOM contract the checks drive:
//   - every attribute group is a radio group carrying data-tool-input with
//     the tool-spec input id (sex, age, ethnicity, eye-color, hair-color,
//     hair-length, emotion); each option is a native radio whose value is
//     the tool-spec value string (lowercase slugs, consolidated age bands);
//   - [data-face-frame][data-state="ready"] appears within seconds of load
//     and the canvas's pixels change after every chip press and Random;
//   - the caption lives in figcaption[data-face-attrs][data-tool-output].
//
// The optional choices (hair colour, hair length, emotion) fold under the
// "More options" disclosure, exactly as the approved comp draws it.

import { useEffect, useRef, useState } from "react";
import { drawFace, downloadFacePng } from "@/lib/face-export";
import {
  type AgeBand,
  type Emotion,
  type Ethnicity,
  type EyeColor,
  type FaceParams,
  type HairColor,
  type HairLength,
  type Sex,
} from "@/lib/faces";
import type { FaceGeneratorStrings } from "@/lib/ui-strings";

// The control values are the tool-spec value strings; the renderer's own
// vocabulary lives in lib/faces, so a spec value is mapped to its renderer
// form right before drawing.
type SpecAge = "0-17" | "18-29" | "30-44" | "45-59" | "60-plus";
type SpecEthnicity =
  | "african"
  | "east-asian"
  | "south-asian"
  | "latino"
  | "european"
  | "middle-eastern";
type SpecEmotion = "neutral" | "smiling" | "serious" | "surprised";

type SpecFace = {
  sex: Sex;
  age: SpecAge;
  ethnicity: SpecEthnicity;
  eyeColor: EyeColor;
  hairColor: HairColor;
  hairLength: HairLength;
  emotion: SpecEmotion;
  seed: number;
};

const DEFAULT_FACE: SpecFace = {
  sex: "female",
  age: "18-29",
  ethnicity: "european",
  eyeColor: "green",
  hairColor: "brown",
  hairLength: "long",
  emotion: "smiling",
  seed: 101,
};

const AGE_ORDER: readonly SpecAge[] = ["0-17", "18-29", "30-44", "45-59", "60-plus"];
const ETHNICITY_ORDER: readonly SpecEthnicity[] = [
  "african",
  "east-asian",
  "south-asian",
  "latino",
  "european",
  "middle-eastern",
];
const EYE_COLORS: readonly EyeColor[] = ["brown", "blue", "green", "hazel", "grey"];
const HAIR_COLORS: readonly HairColor[] = ["black", "brown", "blonde", "red", "grey"];
const HAIR_LENGTHS: readonly HairLength[] = ["short", "medium", "long"];
const EMOTION_ORDER: readonly SpecEmotion[] = ["neutral", "smiling", "serious", "surprised"];

const ETHNICITY_TO_ENGINE: Record<SpecEthnicity, Ethnicity> = {
  "african": "African",
  "east-asian": "East Asian",
  "south-asian": "South Asian",
  "latino": "Latino",
  "european": "European",
  "middle-eastern": "Middle Eastern",
};
const EMOTION_TO_ENGINE: Record<SpecEmotion, Emotion> = {
  "neutral": "neutral",
  "smiling": "smile",
  "serious": "serious",
  "surprised": "surprise",
};

// "0–17" renders as a child inside that band, chosen by the seed; the caption
// says "0–17", which the drawn face sits within. The other consolidated band
// is "60-plus" → "60+".
function engineAge(age: SpecAge, seed: number): AgeBand {
  if (age === "0-17") {
    const childBands: readonly AgeBand[] = ["0-2", "3-12", "13-17"];
    return childBands[seed % childBands.length];
  }
  if (age === "60-plus") return "60+";
  return age;
}

function engineFace(face: SpecFace): FaceParams {
  return {
    sex: face.sex,
    seed: face.seed,
    age: engineAge(face.age, face.seed),
    ethnicity: ETHNICITY_TO_ENGINE[face.ethnicity],
    eyeColor: face.eyeColor,
    hairColor: face.hairColor,
    hairLength: face.hairLength,
    emotion: EMOTION_TO_ENGINE[face.emotion],
  };
}

// The readout under the face: the chosen values in their display forms, so
// what a visitor picked is exactly what the caption says.
function specCaption(face: SpecFace, strings: FaceGeneratorStrings): string {
  return [
    face.sex,
    strings.ageBands[face.age],
    strings.ethnicity[ETHNICITY_TO_ENGINE[face.ethnicity]],
    `${strings.hairColor[face.hairColor].toLowerCase()} hair`,
    `${strings.eyeColor[face.eyeColor].toLowerCase()} eyes`,
    strings.emotion[face.emotion].toLowerCase(),
  ].join(", ");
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

export default function FaceGenerator({ strings }: { strings: FaceGeneratorStrings }) {
  const [face, setFace] = useState<SpecFace>(DEFAULT_FACE);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
  };

  const download = async () => {
    setBusy(true);
    setError(null);
    try {
      await downloadFacePng(engineFace(face), `ai-face-${face.seed.toString(36)}.png`);
    } catch {
      setError(strings.downloadError);
    } finally {
      setBusy(false);
    }
  };

  const sexOptions: ChipOption[] = (["female", "male"] as Sex[]).map((value) => ({
    value,
    label: strings.sex[value],
  }));
  const ageOptions: ChipOption[] = AGE_ORDER.map((band) => ({
    value: band,
    label: strings.ageBands[band],
  }));
  const ethnicityOptions: ChipOption[] = ETHNICITY_ORDER.map((value) => ({
    value,
    label: strings.ethnicity[ETHNICITY_TO_ENGINE[value]],
  }));
  const eyeColorOptions: ChipOption[] = EYE_COLORS.map((value) => ({
    value,
    label: strings.eyeColor[value],
  }));
  const hairColorOptions: ChipOption[] = HAIR_COLORS.map((value) => ({
    value,
    label: strings.hairColor[value],
  }));
  const hairLengthOptions: ChipOption[] = HAIR_LENGTHS.map((value) => ({
    value,
    label: strings.hairLength[value],
  }));
  const emotionOptions: ChipOption[] = EMOTION_ORDER.map((value) => ({
    value,
    label: strings.emotion[value],
  }));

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
            {specCaption(face, strings)}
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
            inputId="ethnicity"
            label={strings.ethnicityLabel}
            options={ethnicityOptions}
            current={face.ethnicity}
            onPick={pick("ethnicity")}
          />
          <ChipField
            inputId="eye-color"
            label={strings.eyeColorLabel}
            options={eyeColorOptions}
            current={face.eyeColor}
            onPick={pick("eyeColor")}
          />
        </div>
      </div>

      <details className="more-options">
        <summary>{strings.moreOptions}</summary>
        <div className="more-fields">
          <ChipField
            inputId="hair-color"
            label={strings.hairColorLabel}
            options={hairColorOptions}
            current={face.hairColor}
            onPick={pick("hairColor")}
          />
          <ChipField
            inputId="hair-length"
            label={strings.hairLengthLabel}
            options={hairLengthOptions}
            current={face.hairLength}
            onPick={pick("hairLength")}
          />
          <ChipField
            inputId="emotion"
            label={strings.emotionLabel}
            options={emotionOptions}
            current={face.emotion}
            onPick={pick("emotion")}
          />
        </div>
      </details>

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
        {error ? (
          <p className="tool-status" role="status">
            {error}
          </p>
        ) : null}
      </div>
    </section>
  );
}
