"use client";

// The owner's analytics tags, read from lib/site-config.json's analyticsTags
// (the platform keeps that key current — the site reads the file, never the
// environment). Production only: a preview never loads a vendor tag.

import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

type AnalyticsTag = { type: string; id: string };

const production = process.env.NEXT_PUBLIC_BUILD_ENV === "production";

function pushGtmScript(id: string, src: string) {
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  document.head.appendChild(script);
}

export function SiteAnalytics() {
  const tags = ((siteConfig as { analyticsTags?: AnalyticsTag[] }).analyticsTags ?? []) as AnalyticsTag[];

  useEffect(() => {
    if (!production) return;
    for (const tag of tags) {
      try {
        if (tag.type === "ga4") {
          const w = window as unknown as { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
          if (document.querySelector(`script[src*="googletagmanager.com/gtag/js?id=${encodeURIComponent(tag.id)}"]`)) continue;
          w.dataLayer = w.dataLayer || [];
          if (!w.gtag) w.gtag = function gtag(...args: unknown[]) { w.dataLayer!.push(args); };
          w.gtag("js", new Date());
          w.gtag("config", tag.id);
          pushGtmScript(tag.id, `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tag.id)}`);
        } else if (tag.type === "gtm") {
          const w = window as unknown as { dataLayer?: unknown[] };
          if (document.getElementById("shipsite-gtm-" + tag.id)) continue;
          w.dataLayer = w.dataLayer || [];
          w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
          const holder = document.createElement("span");
          holder.id = "shipsite-gtm-" + tag.id;
          holder.hidden = true;
          document.head.appendChild(holder);
          pushGtmScript(tag.id, `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tag.id)}`);
        } else if (tag.type === "clarity") {
          type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[] };
          const w = window as unknown as { clarity?: ClarityFn };
          if (document.querySelector(`script[src*="clarity.ms/tag/${encodeURIComponent(tag.id)}"]`)) continue;
          if (!w.clarity) {
            const q: unknown[] = [];
            const clarity = ((...args: unknown[]) => { q.push(args); }) as unknown as ClarityFn;
            clarity.q = q;
            w.clarity = clarity;
          }
          pushGtmScript(tag.id, `https://www.clarity.ms/tag/${encodeURIComponent(tag.id)}`);
        }
      } catch {
        // One vendor's failure is never the page's.
      }
    }
  }, [tags]);

  return null;
}

export default SiteAnalytics;
