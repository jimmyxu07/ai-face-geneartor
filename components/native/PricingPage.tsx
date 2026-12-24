// components/native/PricingPage.tsx — the pricing page drawn to the approved
// composition: a short value line with the reproducible
// see-exactly-what-you-get steps above the plans, then the three plan columns
// (Free, the subscription tiers under the monthly/yearly toggle, the one-time
// packs as size rows), the billing FAQ directly below the plans, the feature
// comparison table and the closing action — all in content order. Each paid
// plan's buy control is a CheckoutGate: a checkout link only while the Worker
// reports its payment keys bound and a store product mapped for the tier,
// the coming-soon chip otherwise — never a control that leads to a raw
// backend error.

import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { renderCopy } from "@/lib/copy";
import { siteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import docJson from "@/content/pricing.json";
import { BillingProvider, BillingSwitch, BillingCards } from "./BillingToggle";
import CheckoutGate from "./CheckoutGate";
import CheckoutNotice from "./CheckoutNotice";

type Item = { title: string; body: string };
type TableRow = { cells: string[] };
type TableSpec = {
  caption: string;
  columns: string[];
  rows: TableRow[];
  lastCheckedAt?: string;
};
type Section = {
  id: string;
  title: string;
  body: string;
  items?: Item[];
  steps?: Item[];
  table?: TableSpec;
};

const content = docJson as {
  h1: string;
  heroText: string;
  ctas?: Array<{ label: string; href: string }>;
  sections: Section[];
  faq?: Array<{ question: string; answer: string }>;
  schema?: unknown;
};

type CardSpec = {
  index: number;
  figure: string;
  unit: string;
  per?: string;
  featured?: boolean;
  outlineCta?: boolean;
  checkout?: string;
  checkoutLabel?: string;
};

// The big figures are the prices the pricing contract charges, split out of
// the approved card copy so each plan reads at a glance; `per` is the honest
// per-render price each amount works out to ($9/100, $29/500, $90/1200,
// $290/6000, $19/50, $59/200).
const FREE_CARD: CardSpec = { index: 0, figure: "$0", unit: "nothing to pay", outlineCta: true };

const MONTHLY_CARDS: CardSpec[] = [
  { index: 1, figure: "$9", unit: "a month", per: "$0.09 a render", featured: true, checkout: "pro", checkoutLabel: "Get Pro" },
  { index: 3, figure: "$29", unit: "a month", per: "$0.058 a render", checkout: "studio", checkoutLabel: "Get Studio" },
];

const YEARLY_CARDS: CardSpec[] = [
  { index: 2, figure: "$7.50", unit: "a month", per: "$0.075 a render", featured: true, checkout: "pro-annual", checkoutLabel: "Get Pro yearly" },
  { index: 4, figure: "$24.17", unit: "a month", per: "$0.048 a render", checkout: "studio-annual", checkoutLabel: "Get Studio yearly" },
];

// One-time packs as size rows: the contract's totals with the per-render
// price each works out to ($19 / 50, $59 / 200).
const PACKS: CardSpec[] = [
  { index: 5, figure: "$19", unit: "once", per: "$0.38 a render", checkout: "pack-50", checkoutLabel: "Buy 50 Renders Pack" },
  { index: 6, figure: "$59", unit: "once", per: "$0.30 a render", checkout: "pack-200", checkoutLabel: "Buy 200 Renders Pack" },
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
  const checkout =
    spec.checkout && spec.checkoutLabel
      ? { plan: spec.checkout, label: spec.checkoutLabel }
      : undefined;
  return (
    <div className={`plan-card${spec.featured ? " is-featured" : ""}`}>
      {spec.featured && badge ? <span className="plan-flag">{badge}</span> : null}
      <h3 className="plan-name">{planName(item.title)}</h3>
      <p className="plan-price">
        <span className="plan-figure">{spec.figure}</span>
        <span className="plan-unit">{spec.unit}</span>
      </p>
      {spec.per ? <p className="plan-per">{spec.per}</p> : null}
      <div className="plan-body">{renderCopy(item.body, `plan-${spec.index}`)}</div>
      <div className="plan-cta-row">
        {ctaHref && ctaLabel ? (
          <a
            className={spec.outlineCta ? "btn-outline" : "btn-primary"}
            href={ctaHref}
          >
            {ctaLabel}
          </a>
        ) : null}
        {checkout ? (
          <CheckoutGate plan={checkout.plan} label={checkout.label} chip={chip ?? ""} />
        ) : chip ? (
          <span className="plan-soon">{chip}</span>
        ) : null}
      </div>
    </div>
  );
}

export default function PricingPage() {
  const strings = uiStringsFor(siteConfig.language);
  const byId = (id: string) => content.sections.find((section) => section.id === id);
  const value = byId("value");
  const plans = byId("plans");
  const faqSection = byId("faq");
  const comparison = byId("comparison");
  const cta = byId("cta");
  const table = comparison?.table;
  const lastChecked = table?.lastCheckedAt;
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
            chip={strings.billing.comingSoon}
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
        <CheckoutNotice message={strings.billing.checkoutUnavailable} />

        {value ? (
          <section className="section" id="value" aria-labelledby="value-title">
            <h2 id="value-title">{value.title}</h2>
            <p>{renderCopy(value.body, "value-body")}</p>
            <ol className="value-steps">
              {(value.steps ?? value.items ?? []).map((step) => (
                <li key={step.title}>
                  <strong>{step.title}</strong>
                  <span>{renderCopy(step.body, `value-${step.title.slice(0, 16)}`)}</span>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        {plans ? (
          <section className="section" id="plans" aria-labelledby="plans-title">
            <h2 id="plans-title">{plans.title}</h2>
            <p>{renderCopy(plans.body, "plans-body")}</p>
            <BillingProvider>
              <div className="billing-row">
                <BillingSwitch
                  monthlyLabel={strings.billing.monthly}
                  yearlyLabel={strings.billing.yearly}
                />
              </div>
              <div className="billing-row billing-manage-row">
                <p>
                  {strings.billing.manageLine}{" "}
                  <a href="/api/pay/portal" data-shipsite-billing-portal>
                    {strings.billing.manageLink}
                  </a>
                </p>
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

        {faqSection ? (
          <section className="section" id="faq" aria-labelledby="faq-title">
            <h2 id="faq-title">{faqSection.title}</h2>
            <p>{renderCopy(faqSection.body, "faq-body")}</p>
            {content.faq?.length ? (
              <div className="qa-list">
                {content.faq.map((entry) => (
                  <details className="qa" key={entry.question}>
                    <summary>{entry.question}</summary>
                    <p>{renderCopy(entry.answer, `faq-${entry.question.slice(0, 12)}`)}</p>
                  </details>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        {table ? (
          <section className="section" id="comparison" aria-labelledby="comparison-title">
            <h2 id="comparison-title">{comparison?.title}</h2>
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
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
