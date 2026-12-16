// components/native/AiFaceGeneratorFromTextPage.tsx — the face-from-text
// tool page: the tool is the first screen (only the h1 above it), then the
// approved copy sections from content/face-from-text.json in their order,
// ending back at the tool.

import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/copy";
import { siteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import docJson from "@/content/face-from-text.json";
import FromTextFaceGenerator from "./FromTextFaceGenerator";

type Item = { title: string; body: string };
type FaqEntry = { question: string; answer: string };

const doc = docJson as {
  h1: string;
  heroText: string;
  ctas: Array<{ label: string; href: string; primary?: boolean }>;
  sections: Array<{ id: string; title: string; body: string; items?: Item[] }>;
  faq?: FaqEntry[];
  schema?: unknown;
};

export default function AiFaceGeneratorFromTextPage() {
  const strings = uiStringsFor(siteConfig.language);
  const primaryCta = doc.ctas.find((cta) => cta.primary);
  const secondaryCta = doc.ctas.find((cta) => !cta.primary);

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main" className="page">
        <header className="tool-head">
          <h1>{doc.h1}</h1>
        </header>
        <FromTextFaceGenerator strings={strings.fromText} />
        <div className="hero-intro">
          <p>{renderCopy(doc.heroText, "fromtext-hero")}</p>
        </div>

        {doc.sections.map((section) => {
          if (section.id === "examples" || section.id === "limitations") {
            return (
              <section className="section" id={section.id} key={section.id}>
                <h2>{section.title}</h2>
                <p>{renderCopy(section.body, `${section.id}-body`)}</p>
                <div className="steps-grid">
                  {(section.items ?? []).map((item) => (
                    <div className="step" key={item.title}>
                      <h3>{item.title}</h3>
                      <p>{renderCopy(item.body, `${section.id}-${item.title.slice(0, 12)}`)}</p>
                    </div>
                  ))}
                </div>
              </section>
            );
          }
          if (section.id === "faq") {
            return (
              <section className="section" id={section.id} key={section.id}>
                <h2>{section.title}</h2>
                <p>{renderCopy(section.body, "faq-body")}</p>
                <div className="qa-list">
                  {(doc.faq ?? []).map((entry) => (
                    <details className="qa" key={entry.question}>
                      <summary>{entry.question}</summary>
                      <p>{renderCopy(entry.answer, `faq-${entry.question.slice(0, 12)}`)}</p>
                    </details>
                  ))}
                </div>
              </section>
            );
          }
          if (section.id === "get-started") {
            return (
              <section className="closing" id={section.id} key={section.id}>
                <div className="closing-box">
                  <h2>{section.title}</h2>
                  <p>{renderCopy(section.body, "get-started-body")}</p>
                  {primaryCta ? (
                    <a className="btn-primary" href="#tool">
                      {primaryCta.label}
                    </a>
                  ) : null}
                  {secondaryCta ? (
                    <a href={secondaryCta.href}>{secondaryCta.label}</a>
                  ) : null}
                </div>
              </section>
            );
          }
          return (
            <section className="section" id={section.id} key={section.id}>
              <h2>{section.title}</h2>
              <p>{renderCopy(section.body, `${section.id}-body`)}</p>
            </section>
          );
        })}

      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
