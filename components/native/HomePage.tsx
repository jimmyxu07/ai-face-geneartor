// components/native/HomePage.tsx — the home page: the tool first screen from
// the approved comp (h1 + FaceGenerator), then the approved copy sections in
// content/home.json's order (7/5 row, 5/7 row, FAQ, closing action). Server
// component; the tool is a client island.

import FaceGenerator from "./FaceGenerator";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { RESULT_OFFER } from "@/lib/site-pricing";
import { uiStringsFor } from "@/lib/ui-strings";
import { renderCopy } from "@/lib/copy";
import { siteConfig } from "@/lib/site-config";
import homeJson from "@/content/home.json";

type SectionBody = { title: string; body: string };
type HomeSection = {
  id: string;
  title: string;
  body: string;
  steps?: SectionBody[];
  items?: SectionBody[];
  points?: SectionBody[];
};

const sections = homeJson.sections as HomeSection[];
const byId = Object.fromEntries(sections.map((s) => [s.id, s])) as Record<
  string,
  HomeSection | undefined
>;
const how = byId["how-it-works"];
const examples = byId["examples"];
const usage = byId["usage-rights"];
const limits = byId["limits"];
const close = byId["close"];

export default function HomePage() {
  const strings = uiStringsFor(siteConfig.language);
  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <div className="tool-head">
          <p className="tool-eyebrow">Try it now</p>
          <h1>{homeJson.h1}</h1>
          <p className="tool-sub">Free AI face generator — on this page</p>
        </div>
        <FaceGenerator strings={strings.face} offer={RESULT_OFFER} />
        <div className="hero-intro">
          <p>{renderCopy(homeJson.heroText, "home-hero")}</p>
          <p className="tool-hint">The generator is just above — no sign-up needed.</p>
        </div>

        <div className="section-row section-row-75">
          <div className="section-col" id="how-it-works">
            <h2>{how?.title}</h2>
            <p>{renderCopy(how?.body ?? "", "how-body")}</p>
            <ol className="steps-list">
              {(how?.steps ?? []).map((step, i) => (
                <li key={step.title}>
                  <strong>{step.title}</strong>
                  <p>{renderCopy(step.body, `how-step-${i}`)}</p>
                </li>
              ))}
            </ol>
            <div role="group" className="flow-diagram" aria-label="How a face is drawn: pick attributes, drawn in your browser, download a PNG">
              <div className="flow-step"><span>1</span>Pick the six attributes</div>
              <div className="flow-arrow" aria-hidden="true">→</div>
              <div className="flow-step"><span>2</span>Drawn in your browser</div>
              <div className="flow-arrow" aria-hidden="true">→</div>
              <div className="flow-step"><span>3</span>Watermark-free PNG</div>
            </div>
          </div>
          <div className="section-col" id="examples">
            <h2>{examples?.title}</h2>
            <p>{renderCopy(examples?.body ?? "", "examples-body")}</p>
            <div className="example-cards">
              {(examples?.items ?? []).map((item) => (
                <div className="example-card" key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{renderCopy(item.body, "examples-item")}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="section-row section-row-57">
          <div className="section-col" id="usage-rights">
            <h2>{usage?.title}</h2>
            <p>{renderCopy(usage?.body ?? "", "usage-body")}</p>
          </div>
          <div className="section-col" id="limits">
            <h2>{limits?.title}</h2>
            <p>{renderCopy(limits?.body ?? "", "limits-body")}</p>
            <ul className="points-list">
              {(limits?.points ?? []).map((pt) => (
                <li key={pt.title}>
                  <strong>{pt.title}</strong>
                  <p>{renderCopy(pt.body, "limits-point")}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <section className="section" id="faq">
          <h2>Frequently asked questions</h2>
          <div className="qa-list">
            {homeJson.faq.map((qa) => (
              <details className="qa" key={qa.question}>
                <summary>{qa.question}</summary>
                <p>{renderCopy(qa.answer, `faq-${qa.question.slice(0, 12)}`)}</p>
              </details>
            ))}
          </div>
        </section>

        <div className="closing" id="close">
          <div className="closing-box">
            <h2>{close?.title}</h2>
            <p>{renderCopy(close?.body ?? "", "closing")}</p>
            <a className="btn-primary" href="#tool">
              {homeJson.ctas[0]?.label}
            </a>
          </div>
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
