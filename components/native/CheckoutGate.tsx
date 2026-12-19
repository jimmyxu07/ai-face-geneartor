"use client";

// The pricing page's buy control. A checkout link renders only while the
// Worker reports its payment keys bound AND a store product mapped for the
// tier — until then the visitor sees the coming-soon chip, never a control
// that leads to a raw backend error. The Worker picks its keys by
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
  const [state, setState] = useState<"loading" | "ready" | "off">("loading");

  useEffect(() => {
    let alive = true;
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
