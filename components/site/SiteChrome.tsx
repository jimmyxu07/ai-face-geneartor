"use client";

// components/site/SiteChrome.tsx — this site's shared header and footer.
//
// Chrome contract: pages pass the site config in as props (config: SiteConfig,
// currentPath optional). SiteHeader calls usePathname() itself, so aria-current
// never depends on the page passing currentPath; it renders config.nav as the
// visible header strip, paints config.brandLogo as <img className="brand-logo">
// when it is set, and SiteFooter takes { config } and renders
// config.footerGroups so every legal route stays linkable. The chrome imports
// no config module of its own.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteEvents } from "@/components/SiteEvents";
import { AccountArea } from "@/components/AccountArea";
import PaidReturn from "@/components/site/PaidReturn";
import { renderCopy } from "@/lib/copy";

const CONTACT_PATH = "/contact/";

// The site's own brand mark when no logo image is configured: the camera
// viewfinder corners over a "lens" dot, drawn in the site's palette.
function BrandMark({ size }: { size: number }) {
  return (
    <svg
      className="brand-logo brand-mark"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
    >
      <g fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="square">
        <path d="M10 20 V10 H20" />
        <path d="M44 10 H54 V20" />
        <path d="M54 44 V54 H44" />
        <path d="M20 54 H10 V44" />
      </g>
      <circle className="brand-dot" cx="32" cy="32" r="11" />
    </svg>
  );
}

export function SiteHeader({
  config,
  currentPath,
}: {
  config: SiteConfig;
  currentPath?: string;
}) {
  const pathname = usePathname();
  const current = currentPath ?? pathname ?? "/";
  const ui = uiStringsFor(config.language);
  const strings = ui.chrome;
  const nav = config.nav;
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  const currentAttr = (href: string) => (current === href ? "page" : undefined);

  return (
    <header className="site-header">
      <a className="skip-link" href="#main">{strings.skipToContent}</a>
      <div className="header-row">
        <Link className="ss-brand" href="/" aria-label={strings.home}>
          {config.brandLogo ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img className="brand-logo" src={config.brandLogo} alt="" width={28} height={28} />
          ) : (
            <BrandMark size={28} />
          )}
          <span>{config.brandName}</span>
        </Link>
        <div className="header-menu" ref={rootRef}>
          <nav className="header-nav" aria-label={strings.navLabel}>
            {nav.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={currentAttr(link.href)}
                onClick={() => setOpen(false)}
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="header-actions">
            <Link
              className="header-contact"
              href={CONTACT_PATH}
              aria-current={currentAttr(CONTACT_PATH)}
            >
              {strings.contact}
            </Link>
            <Link className="header-cta" href="/#tool" onClick={() => setOpen(false)}>
              {strings.headerCta}
            </Link>
            <div className="header-account">
              <AccountArea planName={(id) => ui.paid.planNames[id] || id} />
            </div>
            <button
              type="button"
              className="header-burger"
              aria-expanded={open}
              aria-controls="site-menu-drawer"
              aria-label={open ? strings.closeMenu : strings.menu}
              onClick={() => setOpen((v) => !v)}
            >
              <span aria-hidden="true">{open ? "✕" : "☰"}</span>
              <span className="burger-text">{open ? strings.closeMenu : strings.menu}</span>
            </button>
          </div>
          {open ? (
            <div className="menu-drawer" id="site-menu-drawer">
              <nav aria-label={strings.navLabel}>
                {[...nav, { label: strings.contact, href: CONTACT_PATH }].map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={currentAttr(link.href)}
                    onClick={() => setOpen(false)}
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>
              <Link className="menu-cta" href="/#tool" onClick={() => setOpen(false)}>
                {strings.headerCta}
              </Link>
              <AccountArea layout="list" planName={(id) => ui.paid.planNames[id] || id} />
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const ui = uiStringsFor(config.language);
  const strings = ui.chrome;
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer">
      <div className="footer-grid">
        <div className="footer-brand">
          <Link className="ss-brand" href="/" aria-label={strings.home}>
            {config.brandLogo ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img className="brand-logo" src={config.brandLogo} alt="" width={24} height={24} />
            ) : (
              <BrandMark size={24} />
            )}
            <span>{config.brandName}</span>
          </Link>
          <p className="footer-note">{renderCopy(config.footerNote ?? "", "footer-note")}</p>
        </div>
        {(config.footerGroups ?? []).map((group) => (
          <nav className="footer-group" key={group.title} aria-label={group.title}>
            <h2>{group.title}</h2>
            <ul>
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="footer-smallprint">
        <p>© {year} {config.brandName}. {strings.smallprint}</p>
      </div>
      <SiteEvents />
      <PaidReturn strings={ui.paid} />
    </footer>
  );
}
