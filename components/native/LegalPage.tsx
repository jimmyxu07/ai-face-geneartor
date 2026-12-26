// components/native/LegalPage.tsx — the shared document page for the four
// legal routes: the approved copy rendered in order. JSON-LD is the platform
// shell's job, so none is emitted here. Each route passes its own pathname
// for the header's aria-current state.

import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { siteConfig } from "@/lib/site-config";
import { renderCopy } from "@/lib/copy";

type LegalCta = { label: string; href: string; primary?: boolean };
type LegalSection = { id: string; title: string; body: string; items?: { title: string; body: string }[] };

type LegalDoc = {
  title: string;
  h1?: string;
  heroText: string;
  ctas?: LegalCta[];
  sections: LegalSection[];
  faq?: { question: string; answer: string }[];
  schema?: unknown;
};

export default function LegalPage({
  doc,
  pathname,
}: {
  doc: LegalDoc;
  pathname: string;
}) {
  return (
    <>
      <SiteHeader config={siteConfig} currentPath={pathname} />
      <main id="main" className="page">
        <div className="doc-head">
          <h1>{doc.h1 ?? doc.title}</h1>
        </div>
        <div className="hero-intro hero-intro-left">
          <p>{renderCopy(doc.heroText, "legal-hero")}</p>
        </div>
        {(doc.ctas ?? []).map((cta) => (
          <p className="doc-ctas" key={cta.href}>
            <a href={cta.href}>{cta.label}</a>
          </p>
        ))}
        <div className="doc-body">
          {doc.sections.map((section) => (
            <section className="section" id={section.id} key={section.id}>
              <h2>{section.title}</h2>
              <p>{renderCopy(section.body, `doc-${section.id}`)}</p>
              {section.items ? (
                <ul className="guide-list">
                  {section.items.map((item) => (
                    <li key={item.title}>
                      <strong>{item.title}</strong>
                      <span>{renderCopy(item.body, `doc-${section.id}-${item.title.slice(0, 16)}`)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </div>
        {doc.faq?.length ? (
          <section className="section" id="faq">
            <h2>Frequently asked questions</h2>
            {doc.faq.map((entry) => (
              <details className="ss-faq-item" key={entry.question}>
                <summary>{entry.question}</summary>
                <div className="ss-faq-answer">{renderCopy(entry.answer, `doc-faq-${entry.question.slice(0, 16)}`)}</div>
              </details>
            ))}
          </section>
        ) : null}
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
