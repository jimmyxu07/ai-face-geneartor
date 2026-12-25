"use client";

// The pricing page's buy control. The checkout link is part of the page's
// HTML (server-rendered) so the plan's call to action is always there for a
// visitor and a crawler alike; after hydration the Worker's /api/pay/status
// decides whether it stays (keys bound AND a store product mapped for the
// tier) or swaps to the coming-soon chip. The Worker picks its keys by
// environment, so the same page shows working test checkouts on the preview
// and, once the owner connects the live pair, live checkouts in production.

import { useEffect, useState } from "react";

export default function CheckoutGate({
  plan,
  label,
  chip,
}: {
  plan: string;
  label: string;
  chip: string;
}) {
  const [state, setState] = useState<"ready" | "off">("ready");

  useEffect(() => {
    let alive = true;
    if (new URLSearchParams(window.location.search).get("checkout") === "unavailable") {
      // Owner principle: after a failed checkout the Get Pro control stays
      // clickable — the visitor decides whether to try again, the button is
      // never swapped for a disabled chip while payment activation is still
      // in progress.
      return;
    }
    fetch("/api/pay/status")
      .then((response) => response.json())
      .then((data: { keysBound?: boolean; products?: Record<string, string> }) => {
        if (!alive) return;
        const mapped = Boolean(data.products && data.products[plan]);
        setState(data.keysBound && mapped ? "ready" : "off");
      })
      .catch(() => {
        if (alive) setState("off");
      });
    return () => {
      alive = false;
    };
  }, [plan]);

  if (state === "ready") {
    return (
      <a
        className="btn-primary"
        href={`/api/pay/checkout?plan=${encodeURIComponent(plan)}`}
        data-shipsite-checkout
        data-product={plan}
        data-shipsite-cta
        data-shipsite-moment="page"
      >
        {label}
      </a>
    );
  }
  return <span className="plan-soon">{chip}</span>;
}
