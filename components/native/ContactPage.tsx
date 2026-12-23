// components/native/ContactPage.tsx — the contact page composed to the
// approved drawing: the working message form leads (the page's one primary
// surface), the "what to write about" guide sits beside it, what the site
// cannot help with closes the page. Posting goes to the site's own Worker,
// which stores the message in the site's D1 database.

import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/copy";
import { siteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import docJson from "@/content/contact.json";
import ContactForm from "./ContactForm";

type Item = { title: string; body: string };

const content = docJson as {
  h1: string;
  heroText: string;
  ctas: Array<{ label: string; href: string; primary?: boolean }>;
  sections: Array<{ id: string; title: string; body: string; items?: Item[] }>;
};

export default function ContactPage() {
  const strings = uiStringsFor(siteConfig.language);
  const byId = (id: string) => content.sections.find((s) => s.id === id);
  const whatToWrite = byId("what-to-write");
  const below = content.sections.filter((section) => section.id !== "what-to-write");

  return (
    <>
      <SiteHeader config={siteConfig} currentPath="/contact/" />
      <main id="main" className="page">
        <div className="doc-head">
          <h1>{content.h1}</h1>
          {(content.ctas ?? []).map((cta) =>
            cta.href !== "/contact/" ? (
              <p className="doc-ctas" key={cta.href}>
                <a href={cta.href}>{cta.label}</a>
              </p>
            ) : null
          )}
        </div>
        {content.heroText ? (
          <div className="hero-intro hero-intro-left">
            <p>{renderCopy(content.heroText, "contact-hero")}</p>
          </div>
        ) : null}

        <div className="contact-row">
          <section
            className="contact-col contact-form-section"
            id="message-form"
            aria-labelledby="message-form-title"
          >
            <h2 id="message-form-title">{strings.contact.formLabel}</h2>
            <ContactForm strings={strings.contact} />
          </section>

          {whatToWrite ? (
            <aside className="contact-col contact-guide" id={whatToWrite.id}>
              <h2>{whatToWrite.title}</h2>
              <p>{renderCopy(whatToWrite.body, "what-to-write-body")}</p>
              {whatToWrite.items ? (
                <ul className="guide-list">
                  {whatToWrite.items.map((item) => (
                    <li key={item.title}>
                      <strong>{item.title}</strong>
                      <span>{renderCopy(item.body, `guide-${item.title}`)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </aside>
          ) : null}
        </div>

        {below.map((section) => (
          <section
            className="section"
            key={section.id}
            id={section.id}
            aria-labelledby={`${section.id}-title`}
          >
            <h2 id={`${section.id}-title`}>{section.title}</h2>
            <p>{renderCopy(section.body, `${section.id}-body`)}</p>
            {section.items ? (
              <ul className="guide-list">
                {section.items.map((item) => (
                  <li key={item.title}>
                    <strong>{item.title}</strong>
                    <span>{renderCopy(item.body, `sec-${section.id}-${item.title.slice(0, 16)}`)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
