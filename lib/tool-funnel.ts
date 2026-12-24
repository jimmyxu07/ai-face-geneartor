"use client";

import { trackSeen } from "@/lib/shipsite-events";

// The conversion funnel's first two in-tool steps, reported by the native tool
// components (components/native/FaceGenerator.tsx and
// FromTextFaceGenerator.tsx) through the site's own measurement kit
// (lib/shipsite-events trackSeen — the same funnel installShipsiteFunnel
// reads, mounted by components/SiteEvents.tsx):
//   - "used tool"   → task_start   — the visitor's first real adjustment of
//     the tool (a chip or Random press, a typed description, an example, a
//     Match press) — never on page load or an initial paint;
//   - "got result"  → task_complete — a user-triggered generation that
//     produced a result.
// Each step reports at most once per browser session per tool (checked and
// set in sessionStorage, with a page-load fallback when storage is
// unavailable), and trackSeen's own dedupe window absorbs any repeat inside
// one burst. Only real visitor actions report — nothing is synthesized, and
// rendering and downloads are untouched.

const SESSION_PREFIX = "aifg-funnel-";

function oncePerSession(step: "used" | "result", tool: string): boolean {
  if (typeof window === "undefined") return false;
  const key = `${SESSION_PREFIX}${tool}-${step}`;
  try {
    if (window.sessionStorage.getItem(key)) return false;
    window.sessionStorage.setItem(key, "1");
    return true;
  } catch {
    // Storage unavailable (private mode): dedupe to this page load only.
    const flags = window as unknown as Record<string, unknown>;
    if (flags[key]) return false;
    flags[key] = true;
    return true;
  }
}

/** "Used tool" — call from the tool's own user-interaction handlers. */
export function reportToolUsed(tool: string): void {
  if (oncePerSession("used", tool)) {
    void trackSeen("task_start", { tool });
  }
}

/** "Got result" — call once the user-triggered generation has produced output. */
export function reportToolResult(tool: string): void {
  if (oncePerSession("result", tool)) {
    void trackSeen("task_complete", { tool });
  }
}
