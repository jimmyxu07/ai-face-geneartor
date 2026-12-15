// components/native/HomePage.tsx — the home page: the tool first screen from
// the approved comp (h1 + FaceGenerator), then the approved copy sections in
// content/home.json's order. Server component; the tool is a client island.

import FaceGenerator from "./FaceGenerator";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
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
};

const sections = homeJson.sections as HomeSection[];

function SectionBlock({ section }: { section: HomeSection }) {
  if (section.id === "how-it-works") {
    return (
      <section className="section" id={section.id}>
        <h2>{section.title}</h2>
        <p>{renderCopy(section.body, `${section.id}-body`)}</p>
        <div className="steps-grid">
          {(section.steps ?? []).map((step) => (
            <div className="step" key={step.title}>
              <h3>{step.title}</h3>
              <p>{renderCopy(step.body, `${section.id}-step`)}</p>
            </div>
          ))}
        </div>
      </section>
    );
  }
  if (section.id === "license-summary") {
    return (
      <section className="section" id={section.id}>
        <h2>{section.title}</h2>
        <p>{renderCopy(section.body, `${section.id}-body`)}</p>
        <div className="license-panels">
          <div className="license-free">
            <h3>{section.items?.[0]?.title}</h3>
            <p>{renderCopy(section.items?.[0]?.body ?? "", "lic-free")}</p>
          </div>
          {section.items?.[1] ? (
            <div className="license-paid">
              <h3>{section.items[1].title}</h3>
              <p>{renderCopy(section.items[1].body, "lic-paid")}</p>
            </div>
          ) : null}
        </div>
      </section>
    );
  }
  if (section.id === "faq") {
    return (
      <section className="section" id={section.id}>
        <h2>{section.title}</h2>
        <p>{renderCopy(section.body, `${section.id}-body`)}</p>
        <div className="qa-list">
          {homeJson.faq.map((qa) => (
            <details className="qa" key={qa.question}>
              <summary>{qa.question}</summary>
              <p>{renderCopy(qa.answer, `faq-${qa.question.slice(0, 12)}`)}</p>
            </details>
          ))}
        </div>
      </section>
    );
  }
  if (section.id === "get-started") {
    return (
      <div className="closing" id={section.id}>
        <div className="closing-box">
          <h2>{section.title}</h2>
          <p>{renderCopy(section.body, "closing")}</p>
          <a className="btn-primary" href="#tool">{homeJson.ctas[0]?.label}</a>
        </div>
      </div>
    );
  }
  return (
    <section className="section" id={section.id}>
      <h2>{section.title}</h2>
      <p>{renderCopy(section.body, `${section.id}-body`)}</p>
    </section>
  );
}

export default function HomePage() {
  const strings = uiStringsFor(siteConfig.language);
  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <div className="tool-head">
          <h1>{homeJson.h1}</h1>
        </div>
        <FaceGenerator strings={strings.face} />
        <div className="hero-intro">
          <p>{renderCopy(homeJson.heroText, "home-hero")}</p>
        </div>
        {sections.map((section) => (
          <SectionBlock key={section.id} section={section} />
        ))}
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
