"use client";

// The home-page tool: the parameter face generator. Everything runs on the
// visitor's own device — the face is drawn from lib/face-svg into a canvas,
// nothing is uploaded. DOM contract the checks drive:
//   - chips carry data-attr (camelCase), data-value (lowercase-kebab) and
//     aria-pressed;
//   - [data-face-frame][data-state="ready"] appears within seconds of load and
//     the canvas's pixels change after every chip press and Random;
//   - the caption lives in figcaption[data-parse].

import { useEffect, useRef, useState } from "react";
import { drawFace, downloadFacePng } from "@/lib/face-export";
import {
  AGE_RANGES,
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

const AGE_ORDER: readonly AgeBand[] = ["child", "young-adult", "adult", "senior"];
type AttrKey = Exclude<keyof FaceParams, "seed">;

function Chip({
  attr,
  value,
  label,
  active,
  onPick,
}: {
  attr: AttrKey;
  value: string;
  label: string;
  active: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      className={"chip" + (active ? " is-on" : "")}
      data-attr={attr}
      data-value={value}
      aria-pressed={active}
      onClick={onPick}
    >
      {label}
    </button>
  );
}

function ChipRow({
  attr,
  ariaLabel,
  values,
  labels,
  current,
  onPick,
}: {
  attr: AttrKey;
  ariaLabel: string;
  values: readonly string[];
  labels: Record<string, string>;
  current: string;
  onPick: (attr: AttrKey, value: string) => void;
}) {
  return (
    <div className="chip-group" role="group" aria-label={ariaLabel}>
      {values.map((value) => (
        <Chip
          key={value}
          attr={attr}
          value={value}
          label={labels[value] ?? value}
          active={current === value}
          onPick={() => onPick(attr, value)}
        />
      ))}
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

  const setAttr = (attr: AttrKey, value: string) => {
    setFace((f) => ({ ...f, [attr]: value }) as FaceParams);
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

  const ageIndex = AGE_ORDER.indexOf(face.age);

  return (
    <section
      className="tool"
      id="tool"
      data-capability="face-generator"
      data-operation="generate"
      data-state={ready ? "ready" : "empty"}
      aria-label={strings.toolLabel}
    >
      <div className="tool-body">
        <figure
          className="face-stage"
          data-face-frame
          data-state={ready ? "ready" : "empty"}
        >
          <canvas
            ref={canvasRef}
            className="face-canvas"
            role="img"
            aria-label={strings.canvasLabel}
            width={680}
            height={800}
          />
          <figcaption data-parse>{faceCaption(face)}</figcaption>
        </figure>

        <div className="tool-controls">
          <div className="field">
            <span className="field-label" id="aifg-sex-label">{strings.sexLabel}</span>
            <ChipRow
              attr="sex"
              ariaLabel={strings.sexLabel}
              values={["female", "male"]}
              labels={strings.sex as unknown as Record<string, string>}
              current={face.sex}
              onPick={setAttr}
            />
          </div>

          <div className="field slider-field">
            <label className="field-label" htmlFor="aifg-age">{strings.ageLabel}</label>
            <div className="slider-row">
              <input
                type="range"
                id="aifg-age"
                min={0}
                max={3}
                step={1}
                value={ageIndex}
                aria-valuetext={strings.ageBands[face.age]}
                onChange={(e) => setAttr("age", AGE_ORDER[Number(e.target.value)] ?? "young-adult")}
              />
              <output className="slider-val" htmlFor="aifg-age">{AGE_RANGES[face.age]}</output>
            </div>
          </div>

          <div className="field">
            <span className="field-label">{strings.ethnicityLabel}</span>
            <ChipRow
              attr="ethnicity"
              ariaLabel={strings.ethnicityLabel}
              values={["african", "east-asian", "south-asian", "latin", "european", "middle-eastern"]}
              labels={strings.ethnicity as unknown as Record<string, string>}
              current={face.ethnicity}
              onPick={setAttr}
            />
          </div>

          <div className="field">
            <span className="field-label">{strings.eyeColorLabel}</span>
            <ChipRow
              attr="eyeColor"
              ariaLabel={strings.eyeColorLabel}
              values={["brown", "blue", "green", "hazel", "grey"]}
              labels={strings.eyeColor as unknown as Record<string, string>}
              current={face.eyeColor}
              onPick={setAttr}
            />
          </div>

          <details className="more-options">
            <summary>{strings.moreOptions}</summary>
            <div className="field">
              <span className="field-label">{strings.hairColorLabel}</span>
              <ChipRow
                attr="hairColor"
                ariaLabel={strings.hairColorLabel}
                values={["black", "brown", "blonde", "red", "grey", "white"]}
                labels={strings.hairColor as unknown as Record<string, string>}
                current={face.hairColor}
                onPick={setAttr}
              />
            </div>
            <div className="field">
              <span className="field-label">{strings.hairLengthLabel}</span>
              <ChipRow
                attr="hairLength"
                ariaLabel={strings.hairLengthLabel}
                values={["short", "medium", "long"]}
                labels={strings.hairLength as unknown as Record<string, string>}
                current={face.hairLength}
                onPick={setAttr}
              />
            </div>
            <div className="field">
              <span className="field-label">{strings.emotionLabel}</span>
              <ChipRow
                attr="emotion"
                ariaLabel={strings.emotionLabel}
                values={["neutral", "smile", "serious", "surprise"]}
                labels={strings.emotion as unknown as Record<string, string>}
                current={face.emotion}
                onPick={setAttr}
              />
            </div>
          </details>

          <div className="tool-actions">
            <button type="button" className="btn-secondary" onClick={randomize}>
              {strings.randomFace}
            </button>
            <button
              type="button"
              className="btn-primary"
              data-tool-action="primary"
              onClick={download}
              aria-busy={busy || undefined}
            >
              {busy ? strings.downloading : strings.downloadPng}
            </button>
          </div>
          {error ? (
            <p className="tool-status" role="status">{error}</p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
