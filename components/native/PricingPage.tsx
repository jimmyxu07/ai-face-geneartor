// components/native/PricingPage.tsx — the pricing page: the plans side by
// side with the contract's prices, a monthly/yearly switch, one comparison
// table and a billing FAQ. Sales are paused for this site (publicSalesAllowed
// is false in lib/site-config.json), so no checkout control is rendered —
// the free browser tool stays the one action.

import { Fragment } from "react";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/copy";
import { siteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import docJson from "@/content/pricing.json";
import BillingToggle from "./BillingToggle";

type Item = { title: string; body: string };
type TableRow = { cells: string[] };
type TableSpec = { caption: string; columns: string[]; rows: TableRow[] };

const content = docJson as {
  h1: string;
  heroText: string;
  ctas?: Array<{ label: string; href: string }>;
  sections: Array<{
    id: string;
    title: string;
    body: string;
    items?: Item[];
    table?: TableSpec;
    lastCheckedAt?: string;
  }>;
  faq?: Array<{ question: string; answer: string }>;
  schema?: unknown;
};

type CardSpec = { index: number; figure: string; unit: string; was?: string; featured?: boolean; comingSoon?: boolean; free?: boolean };

// The big figures are the prices the pricing contract charges, split out of
// the approved card copy so each plan reads at a glance.
const MONTHLY_CARDS: CardSpec[] = [
  { index: 0, figure: "$0", unit: "nothing to pay", free: true },
  { index: 1, figure: "$4", unit: "first month", was: "$9", featured: true, comingSoon: true },
  { index: 3, figure: "$24", unit: "a month", comingSoon: true },
];

const YEARLY_CARDS: CardSpec[] = [
  { index: 0, figure: "$0", unit: "nothing to pay", free: true },
  { index: 2, figure: "$7.50", unit: "a month", featured: true, comingSoon: true },
  { index: 4, figure: "$20", unit: "a month", comingSoon: true },
];

const PACK_CARD: CardSpec = { index: 5, figure: "$29", unit: "once", comingSoon: true };

function planName(title: string): string {
  const dashAt = title.indexOf(" – ");
  return dashAt === -1 ? title : title.slice(0, dashAt);
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// "2026-12-14" -> "14 December 2026", for the price-check stamp beside the table.
function formatDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return year && month && day ? `${day} ${MONTH_NAMES[month - 1]} ${year}` : iso;
}

function PlanCard({
  item,
  spec,
  badge,
  chip,
  ctaHref,
  ctaLabel,
}: {
  item: Item;
  spec: CardSpec;
  badge?: string;
  chip?: string;
  ctaHref?: string;
  ctaLabel?: string;
}) {
  return (
    <div className={`plan-card${spec.featured ? " is-featured" : ""}`}>
      {spec.featured && badge ? <span className="plan-flag">{badge}</span> : null}
      <h3 className="plan-name">{planName(item.title)}</h3>
      <p className="plan-price">
        <span className="plan-figure">{spec.figure}</span>
        {spec.was ? <s className="plan-was">{spec.was}</s> : null}
      </p>
      <p className="plan-unit">{spec.unit}</p>
      <div className="plan-body">{renderCopy(item.body, `plan-${spec.index}`)}</div>
      <div className="plan-cta-row">
        {ctaHref && ctaLabel ? (
          <a className="btn-primary" href={ctaHref}>
            {ctaLabel}
          </a>
        ) : null}
        {chip ? <span className="plan-soon">{chip}</span> : null}
      </div>
    </div>
  );
}

export default function PricingPage() {
  const strings = uiStringsFor(siteConfig.language);
  const plans = content.sections.find((section) => section.id === "plans");
  const items = plans?.items ?? [];
  const pack = items[5];

  const cards = (specs: CardSpec[]) => (
    <div className="plans-grid">
      {specs.map((spec) => {
        const item = items[spec.index];
        if (!item) return null;
        const freeCta = content.ctas?.[0];
        return (
          <PlanCard
            key={item.title}
            item={item}
            spec={spec}
            badge={strings.billing.popularBadge}
            chip={spec.comingSoon ? strings.billing.comingSoon : undefined}
            ctaHref={spec.free ? freeCta?.href ?? "/" : undefined}
            ctaLabel={spec.free ? freeCta?.label ?? strings.billing.freeCta : undefined}
          />
        );
      })}
    </div>
  );

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main" className="page">
        <div className="doc-head">
          <h1>{content.h1}</h1>
        </div>
        {content.heroText ? (
          <div className="hero-intro">
            <p>{renderCopy(content.heroText, "pricing-hero")}</p>
          </div>
        ) : null}

        {content.sections.map((section) => {
          if (section.id === "plans" && plans) {
            return (
              <section className="section" id={plans.id} key={section.id}>
                <h2>{section.title}</h2>
                <p>{renderCopy(section.body, "plans-body")}</p>
                <BillingToggle
                  monthlyLabel={strings.billing.monthly}
                  yearlyLabel={strings.billing.yearly}
                  monthly={cards(MONTHLY_CARDS)}
                  yearly={cards(YEARLY_CARDS)}
                />
                {pack ? (
                  <div className="plans-grid pack-grid">
                    <PlanCard item={pack} spec={PACK_CARD} chip={strings.billing.comingSoon} />
                  </div>
                ) : null}
              </section>
            );
          }
          if (section.id === "comparison" && section.table) {
            return (
              <section className="section" id={section.id} key={section.id}>
                <h2>{section.title}</h2>
                <p>{renderCopy(section.body, "comparison-body")}</p>
                <div className="table-wrap">
                  <table className="compare">
                    <caption>{section.table.caption}</caption>
                    <thead>
                      <tr>
                        {section.table.columns.map((column) => (
                          <th key={column} scope="col">
                            {column}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {section.table.rows.map((row, rowIndex) => (
                        <tr
                          key={row.cells[0] ?? rowIndex}
                          className={rowIndex === 1 || rowIndex === 2 ? "is-featured" : undefined}
                        >
                          {row.cells.map((cell, cellIndex) =>
                            cellIndex === 0 ? (
                              <th key={cellIndex} scope="row">
                                {cell}
                              </th>
                            ) : (
                              <td key={cellIndex}>{cell}</td>
                            ),
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {section.lastCheckedAt ? (
                  <p className="table-checked">
                    {strings.billing.checkedLine}{" "}
                    <time dateTime={section.lastCheckedAt}>
                      {formatDate(section.lastCheckedAt)}
                    </time>
                  </p>
                ) : null}
              </section>
            );
          }
          if (section.id === "cta") {
            return (
              <Fragment key={section.id}>
                {content.faq?.length ? (
                  <section className="section" id="faq">
                    <h2>{strings.billing.faqTitle}</h2>
                    <div className="qa-list">
                      {content.faq.map((entry) => (
                        <details className="qa" key={entry.question}>
                          <summary>{entry.question}</summary>
                          <p>{renderCopy(entry.answer, `faq-${entry.question.slice(0, 12)}`)}</p>
                        </details>
                      ))}
                    </div>
                  </section>
                ) : null}
                <section className="closing" id={section.id}>
                  <div className="closing-box">
                    <h2>{section.title}</h2>
                    <p>{renderCopy(section.body, "cta-body")}</p>
                    <a className="btn-primary" href="/">
                      {strings.billing.freeCta}
                    </a>
                  </div>
                </section>
              </Fragment>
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
