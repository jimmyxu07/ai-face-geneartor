"use client";

// components/site/PaidReturn.tsx — settles a hosted checkout on return.
//
// After the provider's hosted checkout, the Worker's /api/pay/return verified
// the exact original order server-side and sent the buyer back to the landing
// page as `?paid=1&session_id=<provider session>`. The landing page then polls
// GET /api/pay/plan?session_id=<id> until the Worker answers paid:true (the
// grant itself is the Worker's atomic write on the persisted order row — a
// success URL alone proves nothing). On settle it strips the query params, so
// reloading the page never replays them, refreshes the account state the
// header shows, and confirms the outcome in a dismissible strip.

import { useEffect, useState } from "react";
import { refreshAccount } from "@/components/AccountArea";
import type { PaidStrings } from "@/lib/ui-strings";

type Settled = { kind: "paid"; plan: string } | { kind: "failed" };

export default function PaidReturn({ strings }: { strings: PaidStrings }) {
  const [settled, setSettled] = useState<Settled | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("session_id");
    if (!params.get("paid") || !sessionId) return;
    let alive = true;
    let tries = 0;
    const strip = () => {
      const clean = new URL(window.location.href);
      clean.searchParams.delete("paid");
      clean.searchParams.delete("session_id");
      window.history.replaceState(null, "", clean.pathname + clean.search + clean.hash);
    };
    const tick = async (): Promise<void> => {
      tries += 1;
      try {
        const res = await fetch(`/api/pay/plan?session_id=${encodeURIComponent(sessionId)}`, {
          credentials: "same-origin",
          headers: { accept: "application/json" },
        });
        if (res.ok) {
          const data = (await res.json()) as { paid?: boolean; status?: string; plan?: string };
          if (data.paid === true) {
            strip();
            refreshAccount();
            if (alive) setSettled({ kind: "paid", plan: data.plan ?? "free" });
            return;
          }
          if (data.status === "failed") {
            strip();
            if (alive) setSettled({ kind: "failed" });
            return;
          }
        } else if (res.status === 404 && tries >= 3) {
          strip(); // no such order: leave the page clean, no strip
          return;
        }
      } catch {
        // a dropped request while the Worker verifies the order: keep polling
      }
      if (tries < 40 && alive) window.setTimeout(tick, 3000);
    };
    tick();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!settled || dismissed) return;
    const timer = window.setTimeout(() => setDismissed(true), 14000);
    return () => window.clearTimeout(timer);
  }, [settled, dismissed]);

  if (!settled || dismissed) return null;
  const planName =
    settled.kind === "paid" ? strings.planNames[settled.plan] || settled.plan : "";
  return (
    <aside
      role="status"
      aria-live="polite"
      style={{
        position: "fixed",
        left: "16px",
        bottom: "16px",
        zIndex: 60,
        maxWidth: "min(420px, calc(100vw - 32px))",
        display: "flex",
        alignItems: "flex-start",
        gap: "10px",
        padding: "12px 14px",
        borderRadius: "10px",
        border: "2px solid var(--accent, #2563eb)",
        background: "var(--card, #ffffff)",
        color: "var(--text, #111318)",
        boxShadow: "0 8px 24px rgba(15, 23, 42, 0.18)",
        font: "inherit",
      }}
    >
      <p style={{ margin: 0, fontSize: "14px", lineHeight: 1.45, flex: 1 }}>
        {settled.kind === "paid" ? strings.confirmed(planName) : strings.failed}
      </p>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label={strings.dismiss}
        style={{
          border: "none",
          background: "transparent",
          color: "var(--muted, #5b616e)",
          font: "inherit",
          fontSize: "16px",
          lineHeight: 1,
          padding: "6px",
          minWidth: "24px",
          minHeight: "24px",
          cursor: "pointer",
        }}
      >
        ✕
      </button>
    </aside>
  );
}
