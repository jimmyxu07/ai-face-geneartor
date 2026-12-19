// components/native/PricingPage.tsx — the pricing page drawn to the approved
// design: the Free card, the subscription column with the monthly/yearly
// toggle, and the one-time packs as size rows with their per-face prices,
// then the comparison table, the closing action and the billing FAQ. Sales
// are paused for this site (publicSalesAllowed is false in
// lib/site-config.json), so no checkout control is rendered — paid plans
// carry a coming-soon chip and the free browser tool stays the one action.

import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/copy";
import { siteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import docJson from "@/content/pricing.json";
import { BillingProvider, BillingSwitch, BillingCards } from "./BillingToggle";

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

type CardSpec = {
  index: number;
  figure: string;
  unit: string;
  was?: string;
  perFace?: string;
  featured?: boolean;
  comingSoon?: boolean;
};

// The big figures are the prices the pricing contract charges, split out of
// the approved card copy so each plan reads at a glance.
const FREE_CARD: CardSpec = { index: 0, figure: "$0", unit: "nothing to pay" };

const MONTHLY_CARDS: CardSpec[] = [
  { index: 1, figure: "$4", unit: "first month", was: "$9", featured: true, comingSoon: true },
  { index: 3, figure: "$29", unit: "a month", comingSoon: true },
];

const YEARLY_CARDS: CardSpec[] = [
  { index: 2, figure: "$7.50", unit: "a month", featured: true, comingSoon: true },
  { index: 4, figure: "$24.17", unit: "a month", comingSoon: true },
];

// One-time packs as size rows: the contract's totals with the per-face price
// each works out to ($12 / 25, $39 / 100). Sales are paused for this site, so
// the rows carry the coming-soon chip, not a buy button.
const PACKS: CardSpec[] = [
  { index: 5, figure: "$12", unit: "once", perFace: "$0.48 per face", comingSoon: true },
  { index: 6, figure: "$39", unit: "once", perFace: "$0.39 per face", comingSoon: true },
];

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
      {spec.perFace ? <p className="plan-unit">{spec.perFace}</p> : null}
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
  const comparison = content.sections.find((section) => section.id === "comparison");
  const table = comparison?.table;
  const lastChecked = comparison?.lastCheckedAt;
  const cta = content.sections.find((section) => section.id === "cta");
  const items = plans?.items ?? [];
  const byIndex = (index: number) => items[index];
  const freeCta = content.ctas?.[0];

  const cardSet = (specs: CardSpec[]) => (
    <div className="plans-grid plans-sub">
      {specs.map((spec) => {
        const item = byIndex(spec.index);
        if (!item) return null;
        return (
          <PlanCard
            key={item.title}
            item={item}
            spec={spec}
            badge={strings.billing.popularBadge}
            chip={spec.comingSoon ? strings.billing.comingSoon : undefined}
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
          <div className="hero-intro hero-intro-left">
            <p>{renderCopy(content.heroText, "pricing-hero")}</p>
          </div>
        ) : null}

        {plans ? (
          <section className="section" id="plans">
            <h2>{plans.title}</h2>
            <p>{renderCopy(plans.body, "plans-body")}</p>
            <BillingProvider>
              <div className="billing-row">
                <BillingSwitch
                  monthlyLabel={strings.billing.monthly}
                  yearlyLabel={strings.billing.yearly}
                />
              </div>
              <div className="plans-cols">
                <div className="plans-free">
                  {items[0] ? (
                    <PlanCard
                      item={items[0]}
                      spec={FREE_CARD}
                      ctaHref={freeCta?.href ?? "/"}
                      ctaLabel={freeCta?.label ?? strings.billing.freeCta}
                    />
                  ) : null}
                </div>
                <div className="plans-sub-col">
                  <BillingCards
                    monthly={cardSet(MONTHLY_CARDS)}
                    yearly={cardSet(YEARLY_CARDS)}
                  />
                </div>
              <div className="plans-packs">
                <div className="pack-grid">
                  {PACKS.map((spec) => {
                    const item = byIndex(spec.index);
                    if (!item) return null;
                    return (
                      <PlanCard
                        key={item.title}
                        item={item}
                        spec={spec}
                        chip={strings.billing.comingSoon}
                      />
                    );
                  })}
                </div>
                </div>
              </div>
            </BillingProvider>
          </section>
        ) : null}

        {table ? (
          <section className="section" id="comparison">
            <h2>{comparison?.title}</h2>
            <p>{renderCopy(comparison?.body ?? "", "comparison-body")}</p>
            <div className="table-wrap">
              <table className="compare">
                <caption>{table.caption}</caption>
                <thead>
                  <tr>
                    <th scope="col" />
                    {table.columns.map((column) => (
                      <th key={column} scope="col">
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((row, rowIndex) => (
                    <tr key={row.cells[0] ?? rowIndex}>
                      {row.cells.map((cell, cellIndex) =>
                        cellIndex === 0 ? (
                          <th key={cellIndex} scope="row">
                            {cell}
                          </th>
                        ) : (
                          <td key={cellIndex}>{cell}</td>
                        ),
                      )}
                      {Array.from({
                        length: Math.max(0, table.columns.length + 1 - row.cells.length),
                      }).map((_, padIndex) => (
                        <td key={`pad-${padIndex}`} />
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {lastChecked ? (
              <p className="table-checked">
                {strings.billing.checkedLine}{" "}
                <time dateTime={lastChecked}>
                  {formatDate(lastChecked)}
                </time>
              </p>
            ) : null}
          </section>
        ) : null}

        {cta ? (
          <section className="closing" id={cta.id}>
            <div className="closing-box">
              <h2>{cta.title}</h2>
              <p>{renderCopy(cta.body, "cta-body")}</p>
              <a className="btn-primary" href={freeCta?.href ?? "/"}>
                {freeCta?.label ?? strings.billing.freeCta}
              </a>
            </div>
          </section>
        ) : null}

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
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
