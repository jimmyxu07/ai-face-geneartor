// components/native/AiGeneratedFacesPage.tsx — the informational hub page:
// what AI generated faces are and how they are made, with the site's own
// generator embedded mid-page. The approved copy from
// content/ai-generated-faces.json renders in its approved order (what they
// are / how they are made / generator / realistic-or-stylized / limits /
// download / usage / more-ways / start / faq), in the same chrome, sections
// and card family as the other tool pages.

import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/copy";
import { siteConfig } from "@/lib/site-config";
import { RESULT_OFFER } from "@/lib/site-pricing";
import { uiStringsFor } from "@/lib/ui-strings";
import docJson from "@/content/ai-generated-faces.json";
import FaceGenerator from "./FaceGenerator";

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
    items?: Item[];
  }>;
  faq?: FaqEntry[];
};

export default function AiGeneratedFacesPage() {
  const strings = uiStringsFor(siteConfig.language);
  const section = (id: string) => doc.sections.find((s) => s.id === id);
  const what = section("what-they-are");
  const how = section("how-they-are-made");
  const gen = section("generator");
  const style = section("realistic-or-stylized");
  const limits = section("limits");
  const download = section("download");
  const usage = section("usage");
  const more = section("more-ways");
  const start = section("start");

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <div className="tool-head">
          <h1>{doc.h1}</h1>
        </div>
        <div className="hero-intro">
          <p>{renderCopy(doc.heroText, "faces-hero")}</p>
          <p className="hero-ctas">
            {doc.ctas.map((cta) => (
              <a key={cta.label} href={cta.href}>
                {cta.label}
              </a>
            ))}
          </p>
        </div>

        {what ? (
          <section className="section" id="what-they-are">
            <h2>{what.title}</h2>
            <p>{renderCopy(what.body, "what-body")}</p>
            <div className="example-cards">
              {(what.items ?? []).map((item) => (
                <div className="example-card" key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{renderCopy(item.body, "what-item")}</p>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {how ? (
          <section className="section" id="how-they-are-made">
            <h2>{how.title}</h2>
            <p>{renderCopy(how.body, "how-body")}</p>
            <div className="example-cards example-cards-2">
              {(how.items ?? []).map((item) => (
                <div className="example-card" key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{renderCopy(item.body, "how-item")}</p>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {gen ? (
          <>
            <section className="section" id="generator">
              <h2>{gen.title}</h2>
              <p>{renderCopy(gen.body, "gen-body")}</p>
            </section>
            <FaceGenerator strings={strings.face} offer={RESULT_OFFER} />
          </>
        ) : null}

        {style ? (
          <section className="section" id="realistic-or-stylized">
            <h2>{style.title}</h2>
            <p>{renderCopy(style.body, "style-body")}</p>
          </section>
        ) : null}

        {limits ? (
          <section className="section" id="limits">
            <h2>{limits.title}</h2>
            <p>{renderCopy(limits.body, "limits-body")}</p>
            <div className="example-cards example-cards-2">
              {(limits.items ?? []).map((item) => (
                <div className="example-card" key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{renderCopy(item.body, "limits-item")}</p>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {download ? (
          <section className="section" id="download">
            <h2>{download.title}</h2>
            <p>{renderCopy(download.body, "download-body")}</p>
          </section>
        ) : null}

        {usage ? (
          <section className="section" id="usage">
            <h2>{usage.title}</h2>
            <p>{renderCopy(usage.body, "usage-body")}</p>
          </section>
        ) : null}

        {more ? (
          <section className="section" id="more-ways">
            <h2>{more.title}</h2>
            <p>{renderCopy(more.body, "more-body")}</p>
          </section>
        ) : null}

        {start ? (
          <div className="closing" id="start">
            <div className="closing-box">
              <h2>
                <a href="#generator">{start.title}</a>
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
