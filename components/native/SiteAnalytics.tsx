"use client";

// The owner's analytics tags, read from lib/site-config.json's analyticsTags
// (the platform keeps that key current — the site reads the file, never the
// environment). Production only: a preview never loads a vendor tag, and a
// tag without its id is simply not loaded. The component renders nothing:
// every vendor's bootstrap is ordinary code inside this effect and each tag
// is appended to document.head with document.createElement("script"). The
// only script addresses named here are the ones the tags describe: Google's
// tag manager hosts, Clarity, Cloudflare's beacon and the Plausible src the
// config itself carries.

import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

type PlausibleTag = { src?: string; domain?: string };
type AnalyticsTags = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: PlausibleTag;
};

const production = process.env.NEXT_PUBLIC_BUILD_ENV === "production";

function appendScript(src: string, attributes: Record<string, string> = {}, defer = false) {
  const script = document.createElement("script");
  script.src = src;
  if (defer) script.defer = true;
  else script.async = true;
  for (const [name, value] of Object.entries(attributes)) script.setAttribute(name, value);
  document.head.appendChild(script);
}

export function SiteAnalytics() {
  useEffect(() => {
    if (!production) return;
    const tags = (siteConfig as { analyticsTags?: AnalyticsTags }).analyticsTags;
    if (!tags) return;
    const w = window as unknown as {
      dataLayer?: unknown[];
      gtag?: (...args: unknown[]) => void;
      clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
    };

    try {
      // GA4: gtag pushes its arguments object itself (a rest parameter would
      // push an array, which gtag.js ignores, and GA4 records nothing).
      if (tags.ga4 && !document.querySelector(`script[src="https://www.googletagmanager.com/gtag/js?id=${tags.ga4}"]`)) {
        w.dataLayer = w.dataLayer || [];
        if (!w.gtag) {
          w.gtag = function () {
            w.dataLayer!.push(arguments);
          };
        }
        w.gtag("js", new Date());
        w.gtag("config", tags.ga4);
        appendScript(`https://www.googletagmanager.com/gtag/js?id=${tags.ga4}`);
      }
    } catch {
      // One vendor's failure is never the page's.
    }

    try {
      // Google Tag Manager.
      if (tags.gtm && !document.querySelector(`script[src="https://www.googletagmanager.com/gtm.js?id=${tags.gtm}"]`)) {
        w.dataLayer = w.dataLayer || [];
        w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
        appendScript(`https://www.googletagmanager.com/gtm.js?id=${tags.gtm}`);
      }
    } catch {
      // One vendor's failure is never the page's.
    }

    try {
      // Microsoft Clarity.
      if (tags.clarity && !document.querySelector(`script[src="https://www.clarity.ms/tag/${tags.clarity}"]`)) {
        if (!w.clarity) {
          const clarity = function () {
            (w.clarity!.q = w.clarity!.q || []).push(arguments);
          } as ((...args: unknown[]) => void) & { q?: unknown[] };
          clarity.q = [];
          w.clarity = clarity;
        }
        appendScript(`https://www.clarity.ms/tag/${tags.clarity}`);
      }
    } catch {
      // One vendor's failure is never the page's.
    }

    try {
      // Cloudflare Web Analytics: the beacon token is the tag's own value.
      if (tags.cloudflare && !document.querySelector("script[data-cf-beacon]")) {
        appendScript("https://static.cloudflareinsights.com/beacon.min.js", {
          "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
        });
      }
    } catch {
      // One vendor's failure is never the page's.
    }

    try {
      // Plausible: the src is the config's own value, never written here; an
      // unparseable or non-https src is skipped.
      const plausible = tags.plausible;
      if (plausible?.src) {
        let httpsSrc = false;
        try {
          httpsSrc = new URL(plausible.src).protocol === "https:";
        } catch {
          httpsSrc = false;
        }
        if (httpsSrc && !document.querySelector(`script[src="${plausible.src}"]`)) {
          appendScript(plausible.src, { "data-domain": plausible.domain ?? "" }, true);
        }
      }
    } catch {
      // One vendor's failure is never the page's.
    }
  }, []);

  return null;
}

export default SiteAnalytics;
