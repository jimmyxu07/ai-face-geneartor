// lib/copy.tsx — this site's one copy renderer. Approved prose carries inline
// links as [label](href) and emphasis as **bold**; every page prints its
// content/*.json text through renderCopy so links become real <a> elements and
// **bold** becomes <strong>. External links open in a new tab.

import Link from "next/link";
import type { ReactNode } from "react";

export function renderCopy(text: string, keyBase: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part, i) => {
    const key = `${keyBase}-${i}`;
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      const label = link[1];
      const href = link[2];
      return href.startsWith("mailto:") ? (
        <a key={key} href={href}>{label}</a>
      ) : href.startsWith("http") ? (
        <a key={key} href={href} target="_blank" rel="noopener noreferrer">{label}</a>
      ) : (
        <Link key={key} href={href}>{label}</Link>
      );
    }
    const bold = part.match(/^\*\*([^*]+)\*\*$/);
    if (bold) return <strong key={key}>{bold[1]}</strong>;
    return part;
  });
}
