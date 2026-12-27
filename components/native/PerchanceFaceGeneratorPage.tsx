// components/native/PerchanceFaceGeneratorPage.tsx — the free-face-generator
// landing page (tool_adjacent): the same site generator embedded right after
// the h1, then the approved copy from content/perchance-face-generator.json
// in its approved order (generator / what-this-is / controls / from-text /
// download / free-tier / why-here / start / faq), in the same chrome,
// sections and card family as the other tool pages.

import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/copy";
import { siteConfig } from "@/lib/site-config";
import { RESULT_OFFER } from "@/lib/site-pricing";
import { uiStringsFor } from "@/lib/ui-strings";
import docJson from "@/content/perchance-face-generator.json";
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
    items?: Item[];
  }>;
  faq?: FaqEntry[];
};

export default function PerchanceFaceGeneratorPage() {
  const strings = uiStringsFor(siteConfig.language);
  const section = (id: string) => doc.sections.find((s) => s.id === id);
  const gen = section("generator");
  const what = section("what-this-is");
  const controls = section("controls");
  const fromText = section("from-text");
  const download = section("download");
  const freeTier = section("free-tier");
  const why = section("why-here");
  const start = section("start");

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <div className="tool-head">
          <h1>{doc.h1}</h1>
        </div>
        <FaceGenerator strings={strings.face} offer={RESULT_OFFER} />
        <div className="hero-intro">
          <p>{renderCopy(doc.heroText, "perchance-hero")}</p>
        </div>

        {gen ? (
          <section className="section" id="generator">
            <h2>{gen.title}</h2>
            <p>{renderCopy(gen.body, "gen-body")}</p>
          </section>
        ) : null}

        {what ? (
          <section className="section" id="what-this-is">
            <h2>{what.title}</h2>
            <p>{renderCopy(what.body, "what-body")}</p>
          </section>
        ) : null}

        {controls ? (
          <section className="section" id="controls">
            <h2>{controls.title}</h2>
            <p>{renderCopy(controls.body, "controls-body")}</p>
            <div className="example-cards example-cards-3">
              {(controls.items ?? []).map((item) => (
                <div className="example-card" key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{renderCopy(item.body, "controls-item")}</p>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {fromText ? (
          <section className="section" id="from-text">
            <h2>{fromText.title}</h2>
            <p>{renderCopy(fromText.body, "from-text-body")}</p>
          </section>
        ) : null}

        {download ? (
          <section className="section" id="download">
            <h2>{download.title}</h2>
            <p>{renderCopy(download.body, "download-body")}</p>
          </section>
        ) : null}

        {freeTier ? (
          <section className="section" id="free-tier">
            <h2>{freeTier.title}</h2>
            <p>{renderCopy(freeTier.body, "free-tier-body")}</p>
          </section>
        ) : null}

        {why ? (
          <section className="section" id="why-here">
            <h2>{why.title}</h2>
            <p>{renderCopy(why.body, "why-body")}</p>
          </section>
        ) : null}

        {start ? (
          <div className="closing" id="start">
            <div className="closing-box">
              <h2>
                <a href="#tool">{start.title}</a>
              </h2>
              <p>{renderCopy(start.body, "closing")}</p>
            </div>
          </div>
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
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
