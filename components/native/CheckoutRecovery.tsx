"use client";

import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/shipsite-events";

// After a checkout failure the visitor lands back on /pricing with
// ?checkout=unavailable (the backend adds &plan=<tier>). The buy control
// stays clickable (owner principle: the visitor decides), and this component
// improves the wait while payment activation is in progress:
// 1. it retries the checkout once, silently, about two seconds later;
// 2. if that retry still cannot open checkout it shows a friendly inline
//    notice — payments are being activated, try again in a few minutes —
//    with no raw error text, and the visitor stays on /pricing (never a
//    dead-end page);
// 3. it logs the retry outcome as checkout events for measurement.

export default function CheckoutRecovery({
  message,
  checking,
}: {
  message: string;
  checking: string;
}) {
  const [show, setShow] = useState(false);
  const [pending, setPending] = useState(false);
  const ran = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") !== "unavailable") return;
    if (ran.current) return;
    ran.current = true;
    const plan = params.get("plan") ?? "";
    setShow(true);
    setPending(true);

    const timer = setTimeout(() => {
      fetch(`/api/pay/checkout?plan=${encodeURIComponent(plan)}&page=%2Fpricing%2F`, {
        headers: { "X-Shipsite-Checkout": "inline-v1", Accept: "application/json" },
        signal: AbortSignal.timeout(20000),
      })
        .then(async (response) => {
          const body = await response.json().catch(() => ({}));
          const redirect = typeof body?.redirect === "string" ? body.redirect : null;
          if (response.ok && redirect && redirect.startsWith("https://")) {
            track("checkout_retry", { plan_id: plan, outcome: "redirected" });
            window.location.assign(redirect);
            return;
          }
          // Still not available: settle on the friendly notice, stay here.
          track("checkout_retry", { plan_id: plan, outcome: "still_unavailable" });
          setPending(false);
          history.replaceState(null, "", "/pricing/");
        })
        .catch(() => {
          track("checkout_retry", { plan_id: plan, outcome: "retry_failed" });
          setPending(false);
          history.replaceState(null, "", "/pricing/");
        });
    }, 2000);

    return () => clearTimeout(timer);
  }, []);

  if (!show) return null;
  return (
    <p className="checkout-notice" role="status">
      {pending ? checking : message}
    </p>
  );
}
