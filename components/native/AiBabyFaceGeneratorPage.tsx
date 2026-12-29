// components/native/AiBabyFaceGeneratorPage.tsx — the baby-face tool-variant
// page: the same homepage generator opened on the Child age band, then the
// approved copy from content/ai-baby-face-generator.json in its approved
// order (baby-preset / adjust-features / baby-uses / download-rights / faq),
// then one short closing section linking back to the tool.

import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/copy";
import { siteConfig } from "@/lib/site-config";
import { RESULT_OFFER } from "@/lib/site-pricing";
import { uiStringsFor } from "@/lib/ui-strings";
import docJson from "@/content/ai-baby-face-generator.json";
import FaceGenerator from "./FaceGenerator";

type Item = { title: string; body: string };
type FaqEntry = { question: string; answer: string };

const doc = docJson as {
  h1: string;
  hint?: string;
  heroText: string;
  sections: Array<{
    id: string;
    title: string;
    body: string;
    steps?: Item[];
    items?: Item[];
    points?: Item[];
  }>;
  faq?: FaqEntry[];
  close?: { title: string; body: string };
};

export default function AiBabyFaceGeneratorPage() {
  const strings = uiStringsFor(siteConfig.language);
  const section = (id: string) => doc.sections.find((s) => s.id === id);
  const preset = section("baby-preset");
  const adjust = section("adjust-features");
  const uses = section("baby-uses");
  const rights = section("download-rights");
  const close = doc.close;

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <div className="tool-head">
          <h1>{doc.h1}</h1>
          {doc.hint ? <p className="tool-hint">{doc.hint}</p> : null}
        </div>
        <FaceGenerator strings={strings.face} preset={{ age: "Child" }} offer={RESULT_OFFER} />
        <div className="hero-intro">
          <p>{renderCopy(doc.heroText, "baby-hero")}</p>
        </div>

        {preset ? (
          <section className="section" id="baby-preset">
            <h2>{preset.title}</h2>
            <p>{renderCopy(preset.body, "preset-body")}</p>
            <div className="example-cards example-cards-3">
              {(preset.items ?? []).map((item) => (
                <div className="example-card" key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{renderCopy(item.body, "preset-item")}</p>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {adjust ? (
          <section className="section" id="adjust-features">
            <h2>{adjust.title}</h2>
            <p>{renderCopy(adjust.body, "adjust-body")}</p>
            <ol className="steps-list">
              {(adjust.steps ?? []).map((step, i) => (
                <li key={step.title}>
                  <strong>{step.title}</strong>
                  <p>{renderCopy(step.body, `adjust-step-${i}`)}</p>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {uses ? (
          <section className="section" id="baby-uses">
            <h2>{uses.title}</h2>
            <p>{renderCopy(uses.body, "uses-body")}</p>
            <div className="example-cards example-cards-3">
              {(uses.items ?? []).map((item) => (
                <div className="example-card" key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{renderCopy(item.body, "uses-item")}</p>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {rights ? (
          <section className="section" id="download-rights">
            <h2>{rights.title}</h2>
            <p>{renderCopy(rights.body, "rights-body")}</p>
            <ul className="tips-list">
              {(rights.points ?? []).map((point) => (
                <li key={point.title}>
                  <strong>{point.title}</strong>
                  <p>{renderCopy(point.body, "rights-point")}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {doc.faq?.length ? (
          <section className="section" id="faq">
            <h2>Frequently asked questions</h2>
            <div className="qa-list">
              {doc.faq.map((qa) => (
                <details className="qa" key={qa.question}>
                  <summary>{qa.question}</summary>
                  <p>{renderCopy(qa.answer, `faq-${qa.question.slice(0, 12)}`)}</p>
                </details>
              ))}
            </div>
          </section>
        ) : null}

        {close ? (
          <div className="closing" id="close">
            <div className="closing-box">
              <h2>
                <a href="#tool">{close.title}</a>
              </h2>
              <p>{renderCopy(close.body, "close-body")}</p>
            </div>
          </div>
        ) : null}
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
