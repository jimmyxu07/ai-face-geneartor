// components/native/AiBabyFaceGeneratorPage.tsx — the baby-face tool-variant
// page: the same homepage generator opened on the Child age band, then the
// approved copy from content/ai-baby-face-generator.json in its approved
// order (how-it-works / what-you-get / limits / close / faq), ending back at
// the tool.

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
  heroText: string;
  sections: Array<{
    id: string;
    title: string;
    body: string;
    steps?: Item[];
    items?: Item[];
  }>;
  faq?: FaqEntry[];
};

export default function AiBabyFaceGeneratorPage() {
  const strings = uiStringsFor(siteConfig.language);
  const section = (id: string) => doc.sections.find((s) => s.id === id);
  const how = section("how-it-works");
  const get = section("what-you-get");
  const limits = section("limits");
  const close = section("close");

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <div className="tool-head">
          <h1>{doc.h1}</h1>
        </div>
        <FaceGenerator strings={strings.face} preset={{ age: "Child" }} offer={RESULT_OFFER} />
        <div className="hero-intro">
          <p>{renderCopy(doc.heroText, "baby-hero")}</p>
        </div>

        {how ? (
          <section className="section" id="how-it-works">
            <h2>{how.title}</h2>
            <p>{renderCopy(how.body, "how-body")}</p>
            <ol className="steps-list">
              {(how.steps ?? []).map((step, i) => (
                <li key={step.title}>
                  <strong>{step.title}</strong>
                  <p>{renderCopy(step.body, `how-step-${i}`)}</p>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {get ? (
          <section className="section" id="what-you-get">
            <h2>{get.title}</h2>
            <p>{renderCopy(get.body, "get-body")}</p>
            <div className="example-cards example-cards-3">
              {(get.items ?? []).map((item) => (
                <div className="example-card" key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{renderCopy(item.body, "get-item")}</p>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {limits ? (
          <section className="section" id="limits">
            <h2>{limits.title}</h2>
            <p>{renderCopy(limits.body, "limits-body")}</p>
          </section>
        ) : null}

        {close ? (
          <div className="closing" id="close">
            <div className="closing-box">
              <h2>
                <a href="#tool">{close.title}</a>
              </h2>
              <p>{renderCopy(close.body, "closing")}</p>
            </div>
          </div>
        ) : null}

        <section className="section" id="related-pages">
          <h2>Related pages</h2>
          <p>
            Looking for the general free face generator instead of the infant preset? The{" "}
            <a href="/perchance-face-generator/">free AI face generator</a> runs the same engine with no sign-up.
          </p>
        </section>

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
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
