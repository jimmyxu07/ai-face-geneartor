// components/native/BillingToggle.tsx — the monthly/yearly billing state.
// Three pieces share one client-side context: BillingProvider holds the
// period, BillingSwitch renders the toggle row (placed above the plan
// columns so every column starts on the same top line), BillingCards renders
// the card set the period selects (inside the subscription column).

"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

type Period = "monthly" | "yearly";

const BillingContext = createContext<{
  period: Period;
  setPeriod: (period: Period) => void;
}>({ period: "monthly", setPeriod: () => {} });

export function BillingProvider({ children }: { children: ReactNode }) {
  const [period, setPeriod] = useState<Period>("monthly");
  return (
    <BillingContext.Provider value={{ period, setPeriod }}>
      {children}
    </BillingContext.Provider>
  );
}

export function BillingSwitch({
  monthlyLabel,
  yearlyLabel,
}: {
  monthlyLabel: string;
  yearlyLabel: string;
}) {
  const { period, setPeriod } = useContext(BillingContext);
  return (
    <div
      className="billing-toggle"
      role="group"
      aria-label={`${monthlyLabel} / ${yearlyLabel}`}
    >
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
  );
}

export function BillingCards({
  monthly,
  yearly,
}: {
  monthly: ReactNode;
  yearly: ReactNode;
}) {
  const { period } = useContext(BillingContext);
  // Both sets stay in the page's HTML: the toggle only switches which set
  // shows, so the yearly checkout links exist even while monthly is shown.
  return (
    <>
      <div hidden={period !== "monthly"}>{monthly}</div>
      <div hidden={period !== "yearly"}>{yearly}</div>
    </>
  );
}
