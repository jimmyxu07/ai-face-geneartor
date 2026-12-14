// The selling funnel's marks -> measurement events (platform kit contract:
// lib/shipsite-funnel.d.ts). Reports paywall_shown when a marked card becomes
// visible and cta_click on a press of a marked control; in session mode a
// checkout press also hands the checkout link a first-party reference (sfr)
// so the order can be linked back to the consenting visit. First installer on
// a page wins; window.__shipsiteFunnel is the one delegate.
const REF_KEY = "shipsite_ref";
const hex = (bytes) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
const clean = (v) => (typeof v === "string" && v.length <= 60 ? v : "");
const propsFor = (el) => {
  const d = el.dataset || {};
  const props = {};
  const moment = clean(d.shipsiteMoment) || clean(d.shipsitePaywall) || "";
  if (moment) props.where = moment;
  const offer = clean(d.shipsiteOffer);
  if (offer) props.offer_id = offer;
  const product = clean(d.product);
  if (product) props.product = product;
  const variant = clean(d.variant);
  if (variant) props.variant = variant;
  const reason = clean(d.shipsiteReason);
  if (reason) props.reason = reason;
  return props;
};
export const eventAliases = { checkout_click: "cta_click", paywall_visible: "paywall_shown", plan_view: "price_view" };
export function installShipsiteFunnel(track, mayReport) {
  if (typeof window === "undefined") return null;
  const w = window;
  if (w.__shipsiteFunnel) return w.__shipsiteFunnel;
  const shown = new WeakSet();
  const linked = () => (typeof mayReport === "function" ? mayReport() : true);
  const linkRef = () => {
    if (!linked()) return "";
    try {
      const kept = JSON.parse(sessionStorage.getItem(REF_KEY) || "null");
      const id = kept && typeof kept.id === "string" && /^[0-9a-f]{16}$/.test(kept.id) ? kept.id : hex(8);
      sessionStorage.setItem(REF_KEY, JSON.stringify({ id, at: Date.now() }));
      w.__shipsiteRef = id;
      return id;
    } catch {
      return "";
    }
  };
  const showPaywall = (el) => {
    if (!el || shown.has(el)) return;
    shown.add(el);
    track("paywall_shown", propsFor(el), { kit: true });
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.right > 0 && r.top < (w.innerHeight || 800) && r.left < (w.innerWidth || 1200);
  };
  const scan = () => document.querySelectorAll("[data-shipsite-paywall]").forEach((el) => { if (visible(el)) showPaywall(el); });
  let observer = null;
  try {
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) showPaywall(entry.target);
    }, { threshold: 0.4 });
    document.querySelectorAll("[data-shipsite-paywall]").forEach((el) => observer.observe(el));
  } catch {
    scan();
    w.addEventListener("scroll", scan, { passive: true });
  }
  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const cta = target && target.closest("[data-shipsite-cta]");
    if (cta) track("cta_click", propsFor(cta), { kit: true });
    const checkout = target && target.closest("a[data-shipsite-checkout]");
    if (checkout && linked()) {
      const ref = linkRef();
      if (ref) {
        const url = new URL(checkout.href, w.location.href);
        if (!url.searchParams.has("sfr")) {
          url.searchParams.set("sfr", ref);
          checkout.href = url.pathname + url.search + url.hash;
        }
      }
    }
  }, true);
  const delegate = { refresh: () => { scan(); if (observer) document.querySelectorAll("[data-shipsite-paywall]").forEach((el) => observer.observe(el)); }, ref: () => (linked() ? String(w.__shipsiteRef || "") : "") };
  w.__shipsiteFunnel = delegate;
  return delegate;
}
