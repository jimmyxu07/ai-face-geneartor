// components/native/AiFaceGeneratorFromTextPage.tsx — the face-from-text tool
// page: the h1 and the tool are the first screen (per the approved drawing:
// nav / hero + tool / how-it-works / prompt-tips / limits / faq), with the
// approved copy from content/face-from-text.json in its order.

import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/copy";
import { siteConfig } from "@/lib/site-config";
import { RESULT_OFFER } from "@/lib/site-pricing";
import { uiStringsFor } from "@/lib/ui-strings";
import docJson from "@/content/face-from-text.json";
import FromTextFaceGenerator from "./FromTextFaceGenerator";

type Item = { title: string; body: string };
type FaqEntry = { question: string; answer: string };

const doc = docJson as {
  h1: string;
  heroText: string;
  ctas: Array<{ label: string; href: string; primary?: boolean }>;
  sections: Array<{
    id: string;
    title: string;
    body: string;
    steps?: Item[];
    items?: Item[];
  }>;
  faq?: FaqEntry[];
};

export default function AiFaceGeneratorFromTextPage() {
  const strings = uiStringsFor(siteConfig.language);
  const section = (id: string) => doc.sections.find((s) => s.id === id);
  const how = section("how-it-works");
  const tips = section("prompt-tips");
  const limits = section("limits");

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <div className="tool-head">
          <h1>{doc.h1}</h1>
        </div>
        <FromTextFaceGenerator strings={strings.fromText} offer={RESULT_OFFER} />
        <div className="hero-intro">
          <p>{renderCopy(doc.heroText, "fromtext-hero")}</p>
          <p className="hero-ctas">
            {doc.ctas.map((cta) => (
              <a key={cta.label} href={cta.href}>
                {cta.label}
              </a>
            ))}
          </p>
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

        {tips ? (
          <section className="section" id="prompt-tips">
            <h2>{tips.title}</h2>
            <p>{renderCopy(tips.body, "tips-body")}</p>
            <ul className="tips-list">
              {(tips.items ?? []).map((tip) => (
                <li key={tip.title}>
                  <strong>{tip.title}</strong>
                  <p>{renderCopy(tip.body, "tips-item")}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {limits ? (
          <section className="section" id="limits">
            <h2>{limits.title}</h2>
            <p>{renderCopy(limits.body, "limits-body")}</p>
          </section>
        ) : null}

        <section className="section" id="related-pages">
          <h2>Related pages</h2>
          <p>
            Rather steer the face with sliders than write a description? The{" "}
            <a href="/perchance-face-generator/">free AI face generator</a> gives you the same engine with six
            attribute controls, free and without sign-up.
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
