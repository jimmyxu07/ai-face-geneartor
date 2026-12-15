"use client";

// The home-page tool: the parameter face generator. Everything runs on the
// visitor's own device — the face is drawn into a canvas, nothing is
// uploaded. DOM contract the checks drive:
//   - every attribute group is a radio group carrying data-tool-input with
//     the tool-spec input id (sex, age-band, ethnicity, eye-color,
//     hair-color, hair-length, emotion); each option is a native radio whose
//     value is the tool-spec value string;
//   - [data-face-frame][data-state="ready"] appears within seconds of load
//     and the canvas's pixels change after every chip press and Random;
//   - the caption lives in figcaption[data-parse][data-tool-output].

import { useEffect, useRef, useState } from "react";
import { drawFace, downloadFacePng } from "@/lib/face-export";
import {
  AGE_RANGES,
  ETHNICITY_CAPTIONS,
  faceCaption,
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

const DEFAULT_FACE: FaceParams = {
  sex: "female",
  age: "young-adult",
  ethnicity: "european",
  eyeColor: "green",
  hairColor: "brown",
  hairLength: "long",
  emotion: "smile",
  seed: 101,
};

const AGE_ORDER: readonly AgeBand[] = ["child", "teen", "young-adult", "adult", "senior"];
const EYE_COLORS: readonly EyeColor[] = ["brown", "blue", "green", "hazel", "grey"];
const HAIR_COLORS: readonly HairColor[] = ["black", "brown", "blonde", "red", "grey"];
const HAIR_LENGTHS: readonly HairLength[] = ["short", "medium", "long"];
// Emotion radio values are the tool-spec strings; the internal spellings map
// to the emotion the renderer draws.
const EMOTION_EXTERNAL: readonly string[] = ["neutral", "smiling", "serious", "surprised"];
const EMOTION_INTERNAL: Record<string, Emotion> = {
  neutral: "neutral",
  smiling: "smile",
  serious: "serious",
  surprised: "surprise",
};

type AttrKey = Exclude<keyof FaceParams, "seed">;
type ChipOption = { value: string; label: string; internal: string };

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
  onPick: (internal: string) => void;
}) {
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="chip-group" role="radiogroup" aria-label={label} data-tool-input={inputId}>
        {options.map((option) => (
          <label key={option.value} className={"chip" + (current === option.internal ? " is-on" : "")}>
            <input
              type="radio"
              className="chip-input"
              name={`aifg-${inputId}`}
              value={option.value}
              checked={current === option.internal}
              onChange={() => onPick(option.internal)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </div>
  );
}

export default function FaceGenerator({ strings }: { strings: FaceGeneratorStrings }) {
  const [face, setFace] = useState<FaceParams>(DEFAULT_FACE);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    drawFace(canvas, face)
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
    (attr: AttrKey) =>
    (internal: string) => {
      setError(null);
      setFace((f) => ({ ...f, [attr]: internal }) as FaceParams);
    };

  const randomize = () => {
    setError(null);
    setFace((f) => ({ ...f, seed: 1 + Math.floor(Math.random() * 1_000_000) }));
  };

  const download = async () => {
    setBusy(true);
    setError(null);
    try {
      await downloadFacePng(face, `ai-face-${face.seed.toString(36)}.png`);
    } catch {
      setError(strings.downloadError);
    } finally {
      setBusy(false);
    }
  };

  const sexOptions: ChipOption[] = (["female", "male"] as Sex[]).map((value) => ({
    value,
    label: strings.sex[value],
    internal: value,
  }));
  const ageOptions: ChipOption[] = AGE_ORDER.map((band) => ({
    value: AGE_RANGES[band],
    label: strings.ageBands[band],
    internal: band,
  }));
  const ethnicityOptions: ChipOption[] = (Object.keys(ETHNICITY_CAPTIONS) as Ethnicity[]).map(
    (value) => ({
      value: ETHNICITY_CAPTIONS[value],
      label: strings.ethnicity[value],
      internal: value,
    }),
  );
  const eyeColorOptions: ChipOption[] = EYE_COLORS.map((value) => ({
    value,
    label: strings.eyeColor[value],
    internal: value,
  }));
  const hairColorOptions: ChipOption[] = HAIR_COLORS.map((value) => ({
    value,
    label: strings.hairColor[value],
    internal: value,
  }));
  const hairLengthOptions: ChipOption[] = HAIR_LENGTHS.map((value) => ({
    value,
    label: strings.hairLength[value],
    internal: value,
  }));
  const emotionOptions: ChipOption[] = EMOTION_EXTERNAL.map((value) => ({
    value,
    label: strings.emotion[EMOTION_INTERNAL[value] ?? "neutral"],
    internal: EMOTION_INTERNAL[value] ?? "neutral",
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
        <figure className="face-stage" data-face-frame data-state={ready ? "ready" : "empty"}>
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
          <figcaption className="face-caption" data-parse data-tool-output>
            {faceCaption(face)}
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
            inputId="age-band"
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
      </div>

      <div className="tool-actions capability-actions">
        <button type="button" className="btn-secondary" data-random onClick={randomize}>
          {strings.randomFace}
        </button>
        <button
          type="button"
          className="btn-primary primary"
          data-tool-action="primary"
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
