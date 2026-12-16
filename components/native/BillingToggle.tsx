"use client";

// The pricing page's monthly/yearly switch. Both card sets are rendered into
// the page's HTML; the toggle only changes which set is visible.

import { useState, type ReactNode } from "react";

type Period = "monthly" | "yearly";

export default function BillingToggle({
  monthlyLabel,
  yearlyLabel,
  monthly,
  yearly,
}: {
  monthlyLabel: string;
  yearlyLabel: string;
  monthly: ReactNode;
  yearly: ReactNode;
}) {
  const [period, setPeriod] = useState<Period>("monthly");

  return (
    <div className="plans-block">
      <div className="billing-toggle" role="group" aria-label="Billing period">
        <button
          type="button"
          aria-pressed={period === "monthly"}
          onClick={() => setPeriod("monthly")}
        >
          {monthlyLabel}
        </button>
        <button
          type="button"
          aria-pressed={period === "yearly"}
          onClick={() => setPeriod("yearly")}
        >
          {yearlyLabel}
        </button>
      </div>
      <div hidden={period !== "monthly"}>{monthly}</div>
      <div hidden={period !== "yearly"}>{yearly}</div>
    </div>
  );
}
