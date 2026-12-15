// components/native/ContactPage.tsx — the contact page: the message form is
// the main column with "what to write about" beside it, then the remaining
// section below. Posting goes to the site's own Worker, which stores the
// message in D1.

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
  const heroCta = content.ctas[0];
  const whatToWrite = content.sections[0];
  const rest = content.sections.slice(1);

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main" className="page">
        <div className="doc-head">
          <h1>{content.h1}</h1>
        </div>
        <div className="hero-intro">
          <p>{renderCopy(content.heroText, "contact-hero")}</p>
        </div>
        {heroCta ? (
          <p className="doc-ctas">
            <a href={heroCta.href}>{heroCta.label}</a>
          </p>
        ) : null}

        <div className="contact-grid">
          <ContactForm strings={strings.contact} />
          <aside className="contact-topics">
            {whatToWrite ? (
              <>
                <h2>{whatToWrite.title}</h2>
                <p className="contact-topics-intro">
                  {renderCopy(whatToWrite.body, "what-to-write-body")}
                </p>
                {(whatToWrite.items ?? []).map((item, index) => (
                  <div className="topic" key={item.title}>
                    <h3>{item.title}</h3>
                    <p>{renderCopy(item.body, `what-to-write-${index}`)}</p>
                  </div>
                ))}
              </>
            ) : null}
          </aside>
        </div>

        {rest.map((section) => (
          <section className="section" id={section.id} key={section.id}>
            <h2>{section.title}</h2>
            <p>{renderCopy(section.body, `${section.id}-body`)}</p>
          </section>
        ))}
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
