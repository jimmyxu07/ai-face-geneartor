// components/native/AiBabyFaceGeneratorPage.tsx — the baby-face tool-variant
// page: the same homepage generator preset to the Child age band, then the
// approved copy sections from content/ai-baby-face-generator.json in their
// order, ending back at the tool.

import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/copy";
import { siteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import docJson from "@/content/ai-baby-face-generator.json";
import FaceGenerator from "./FaceGenerator";

type Item = { title: string; body: string };

const doc = docJson as {
  h1: string;
  heroText: string;
  ctas: Array<{ label: string; href: string; primary?: boolean }>;
  sections: Array<{ id: string; title: string; body: string; items?: Item[] }>;
};

export default function AiBabyFaceGeneratorPage() {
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
        <FaceGenerator strings={strings.face} preset={{ age: "child" }} />
        <div className="hero-intro">
          <p>{renderCopy(doc.heroText, "baby-hero")}</p>
        </div>

        {doc.sections.map((section) => {
          if (section.id === "how-it-works") {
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
          if (section.id === "draw-now") {
            return (
              <section className="closing" id={section.id} key={section.id}>
                <div className="closing-box">
                  <h2>{section.title}</h2>
                  <p>{renderCopy(section.body, "draw-now-body")}</p>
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
