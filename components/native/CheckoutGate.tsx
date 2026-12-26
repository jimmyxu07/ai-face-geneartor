"use client";

// The pricing page's buy control. The checkout link is part of the page's
// HTML (server-rendered) so the plan's call to action is always there for a
// visitor and a crawler alike. The button is never disabled or greyed out
// (owner principle); if the checkout open fails the Worker sends the visitor
// back with ?checkout=unavailable and CheckoutRecovery retries once, then
// shows the friendly notice.

export default function CheckoutGate({ plan, label }: { plan: string; label: string; chip?: string }) {
  // Owner principle: the buy control is never greyed out or swapped for a
  // coming-soon chip. The anchor is always rendered and clickable; if the
  // checkout open fails the Worker sends the visitor back with
  // ?checkout=unavailable and CheckoutRecovery retries once, then shows the
  // friendly notice — the visitor decides whether to try again.
  return (
    <a
      className="btn-primary"
      href={`/api/pay/checkout?plan=${encodeURIComponent(plan)}`}
      data-shipsite-checkout
      data-product={plan}
      data-shipsite-cta
      data-shipsite-moment="page"
      onClick={(event) => event.currentTarget.setAttribute("aria-busy", "true")}
    >
      {label}
    </a>
  );
}
