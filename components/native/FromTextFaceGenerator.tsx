"use client";

// The face-from-text tool: the typed description is parsed into face
// attributes on the visitor's own device and matched against the built-in
// tagged library; the closest faces render below with PNG downloads. Nothing
// is uploaded anywhere.

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { drawFace, downloadFacePng } from "@/lib/face-export";
import {
  type FaceParams,
  faceCaption,
  hasAttributes,
  matchLibrary,
  parseDescription,
  parsedCaption,
} from "@/lib/faces";
import { OfferCard, offerIsShowable, type PaywallOffer } from "@/components/Paywall";
import type { FaceFromTextStrings } from "@/lib/ui-strings";
import { reportToolResult, reportToolUsed } from "@/lib/tool-funnel";

const MATCH_COUNT = 6;

export default function FromTextFaceGenerator({
  strings,
  offer,
}: {
  strings: FaceFromTextStrings;
  // The pricing contract's entry offer, passed in by the page; the
  // result-moment card renders with the matched result — never before a run
  // and never on an unparsable description.
  offer?: PaywallOffer;
}) {
  const [description, setDescription] = useState<string>(strings.examples[0] ?? "");
  const [matches, setMatches] = useState<FaceParams[] | null>(null);
  const [parsedText, setParsedText] = useState("");
  const [unknownWords, setUnknownWords] = useState<string[]>([]);
  const [matched, setMatched] = useState(false);
  const [error, setError] = useState("");
  const [busySeed, setBusySeed] = useState<number | null>(null);
  const canvasRefs = useRef<Array<HTMLCanvasElement | null>>([]);
  const touched = useRef(false);

  useEffect(() => {
    if (!matches) return;
    matches.forEach((face, index) => {
      const canvas = canvasRefs.current[index];
      if (canvas) void drawFace(canvas, face);
    });
  }, [matches]);

  const run = (raw: string) => {
    const text = raw.trim();
    if (!text) {
      setError(strings.inputError);
      return;
    }
    // Funnel: a real run (typed description, example or Match) is "used
    // tool"; the painted grid below is "got result". Both dedupe to once per
    // browser session per tool inside lib/tool-funnel.
    reportToolUsed("face-from-text");
    // Parsing and matching run on the visitor's device and finish instantly,
    // so flushSync paints the parsed readout, the grid and its download
    // buttons in the same tick as the press — no staged wait, no async
    // re-render to catch up with.
    flushSync(() => {
      setError("");
      const parsed = parseDescription(text);
      setParsedText(parsedCaption(parsed));
      setUnknownWords(parsed.unknown.slice(0, 6));
      setMatched(hasAttributes(parsed));
      setMatches(matchLibrary(parsed, MATCH_COUNT));
    });
    reportToolResult("face-from-text");
  };

  const download = async (face: FaceParams) => {
    setBusySeed(face.seed);
    try {
      await downloadFacePng(face, `ai-face-${face.seed.toString(36)}.png`);
    } catch {
      setError(strings.downloadError);
    } finally {
      setBusySeed(null);
    }
  };

  return (
    <section
      className="tool tool-fromtext"
      id="tool"
      data-capability="face-from-text"
      data-operation="tool-spec"
      data-state={error ? "error" : matches ? (matched ? "result" : "error") : "empty"}
      data-error={error ? "empty_input" : matches && !matched ? "no_attributes" : undefined}
      aria-label={strings.toolLabel}
    >
      <div className="ftt-form">
        <label className="field-label" htmlFor="ftt-description">
          {strings.inputLabel}
        </label>
        <textarea
          id="ftt-description"
          data-tool-input="description"
          rows={3}
          placeholder={strings.placeholder}
          value={description}
          onChange={(event) => {
            touched.current = true;
            const next = event.target.value;
            setDescription(next);
            // Instant match: the parse is cheap, so every keystroke re-matches
            // on the device — a value set programmatically is answered in the
            // same tick too, not after a debounce.
            const text = next.trim();
            if (!text) {
              setMatches(null);
              setMatched(false);
              return;
            }
            run(text);
          }}
          aria-describedby="ftt-examples-label"
        />
        <div className="ftt-examples">
          <span className="field-label" id="ftt-examples-label">
            {strings.examplesLabel}
          </span>
          <div className="chip-group">
            {strings.examples.map((example) => (
              <button
                key={example}
                type="button"
                className={`chip${description === example ? " is-on" : ""}`}
                data-shipsite-example=""
                aria-current={description === example ? "true" : undefined}
                onClick={() => {
                  touched.current = true;
                  setDescription(example);
                  run(example);
                }}
              >
                {example}
              </button>
            ))}
          </div>
          <p className="ftt-example-credit" data-shipsite-example-credit>
            {strings.examplesCredit}
          </p>
        </div>
        <div className="tool-actions capability-actions">
          <button
            type="button"
            className="btn-primary primary"
            data-tool-action="primary"
            onClick={() => run(description.trim())}
          >
            {strings.match}
          </button>
        </div>
        {error ? (
          <p className="tool-status tool-status-error" role="status">
            {error}
          </p>
        ) : null}
      </div>

      {matches ? (
        <div className="ftt-result" data-tool-output data-state={matched ? "ready" : "error"} aria-live="polite">
          <p className="ftt-parse" data-parse>
              {matched ? (
                <>
                  {strings.parsedReadout} {parsedText}. {strings.closestLine}
                  {unknownWords.length > 0 ? (
                    <> ({strings.partialReadout}: {unknownWords.join(", ")})</>
                  ) : null}
                </>
              ) : (
                <>
                  {strings.partialIntro}
                  {unknownWords.length > 0 ? (
                    <> {strings.partialReadout}: {unknownWords.join(", ")}.</>
                  ) : null}
                </>
              )}
            </p>
            <h3 className="ftt-grid-heading">{strings.matchesHeading}</h3>
            <ul
              className="ftt-grid"
              data-face-grid
              data-state={matched ? "matched" : "partial"}
            >
              {matches.map((face, index) => (
                <li key={face.seed} className="face-card" data-face-card>
                  <canvas
                    ref={(node) => {
                      canvasRefs.current[index] = node;
                    }}
                    className="face-thumb"
                    role="img"
                    aria-label={`${strings.canvasLabel} — ${faceCaption(face)}`}
                    width={340}
                    height={400}
                  />
                  <p className="face-card-caption">{faceCaption(face)}</p>
                  <button
                    type="button"
                    className="btn-secondary btn-download"
                    data-download
                    onClick={() => void download(face)}
                    aria-busy={busySeed === face.seed || undefined}
                  >
                    {busySeed === face.seed ? strings.downloading : strings.download}
                  </button>
                </li>
              ))}
            </ul>
        </div>
      ) : null}

      {matched && offerIsShowable(offer) ? (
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
    </section>
  );
}
