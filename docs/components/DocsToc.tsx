"use client";

import { useEffect, useRef, useState } from "react";
import type { DocsTocEntry } from "../types/docs-data.ts";
import { useDocsHost } from "../lib/docs-context.tsx";
import { useIndicator } from "../lib/use-indicator.ts";

/** "On this page": the sections of the page, following the one in view. */
export function DocsToc({ toc }: { toc: readonly DocsTocEntry[] }) {
  const {
    looks,
    i18n: { t },
  } = useDocsHost();
  const [active, setActive] = useState(toc[0]?.id);
  const list = useRef<HTMLDivElement>(null);
  const indicator = useIndicator(list, "[data-active]", active);

  useEffect(() => {
    const headings = toc.map(({ id }) => document.getElementById(id)).filter((h): h is HTMLElement => h !== null);

    if (headings.length === 0) {
      return;
    }

    // The last heading above the upper third of the window is the section being read.
    const update = () => {
      const line = window.innerHeight / 3;
      const above = headings.filter((h) => h.getBoundingClientRect().top <= line);

      setActive((above.at(-1) ?? headings[0])?.id);
    };

    update();
    window.addEventListener("scroll", update, { passive: true });

    return () => window.removeEventListener("scroll", update);
  }, [toc]);

  return (
    <nav className={looks.toc} aria-label={t("page.onThisPage")}>
      <div className={looks.tocTitle}>{t("page.onThisPage")}</div>
      <div className={looks.tocList} ref={list}>
        <span ref={indicator} className={looks.tocIndicator} hidden aria-hidden />
        {toc.map((entry) => (
          <a
            key={entry.id}
            href={`#${entry.id}`}
            className={entry.depth === 3 ? looks.tocSubLink : looks.tocLink}
            data-active={entry.id === active || undefined}
          >
            {entry.text}
          </a>
        ))}
      </div>
    </nav>
  );
}
