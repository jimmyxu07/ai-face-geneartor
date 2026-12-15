// components/native/ContactPage.tsx — the contact page, composed to the
// approved drawing: the "what to write about" lead, then what helps us answer
// beside what the site cannot help with, then the working message form.
// Posting goes to the site's own Worker, which stores the message in D1.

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
  const byId = (id: string) => content.sections.find((s) => s.id === id);
  const writeUs = byId("write-us");
  const include = byId("include");
  const limits = byId("limits");
  const form = byId("form");

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main" className="page">
        <div className="doc-head">
          <h1>{content.h1}</h1>
          {heroCta ? (
            <p className="doc-ctas">
              <a href={heroCta.href}>{heroCta.label}</a>
            </p>
          ) : null}
        </div>
        {content.heroText ? (
          <div className="hero-intro">
            <p>{renderCopy(content.heroText, "contact-hero")}</p>
          </div>
        ) : null}

        {writeUs ? (
          <section className="section section-lead" id={writeUs.id}>
            <h2>{writeUs.title}</h2>
            <p>{renderCopy(writeUs.body, "write-us-body")}</p>
          </section>
        ) : null}

        <div className="contact-row">
          {[include, limits].map(
            (section) =>
              section ? (
                <section className="contact-col" id={section.id} key={section.id}>
                  <h2>{section.title}</h2>
                  <p>{renderCopy(section.body, `${section.id}-body`)}</p>
                </section>
              ) : null
          )}
        </div>

        {form ? (
          <section className="section contact-form-section" id={form.id}>
            <h2>{form.title}</h2>
            <p>{renderCopy(form.body, "form-body")}</p>
            <ContactForm strings={strings.contact} />
          </section>
        ) : null}
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
