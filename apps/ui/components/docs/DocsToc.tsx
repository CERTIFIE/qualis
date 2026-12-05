"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import type { DocsPage } from "@/lib/docs";
import { useIndicator } from "@/components/docs/nav";

/** "On this page": follows the section in view. */
export function DocsToc({ toc }: { toc: DocsPage["toc"] }) {
  const tr = useTranslations("docs");
  const [active, setActive] = useState(toc[0]?.id);
  const list = useRef<HTMLDivElement>(null);
  const box = useIndicator(list, ".active", [active]);

  useEffect(() => {
    const headings = toc.map((t) => document.getElementById(t.id)).filter((h): h is HTMLElement => h !== null);

    if (!headings.length) {
      return;
    }

    // The last heading above the upper third of the window is the section being read.
    const update = () => {
      const line = window.innerHeight / 3;
      let current = headings[0]!.id;

      for (const h of headings) {
        if (h.getBoundingClientRect().top <= line) {
          current = h.id;
        }
      }

      setActive(current);
    };

    update();
    window.addEventListener("scroll", update, { passive: true });

    return () => window.removeEventListener("scroll", update);
  }, [toc]);

  return (
    <nav className="dtoc" aria-label={tr("onThisPage")}>
      <div className="label dtoc-t">{tr("onThisPage")}</div>
      <div className="dtoc-in" ref={list}>
        {box && <span className="dtoc-ind" style={{ transform: `translateY(${box.top}px)`, height: box.height }} aria-hidden />}
        {toc.map((t) => (
          <a key={t.id} href={`#${t.id}`} className={`${t.depth === 3 ? "sub " : ""}${t.id === active ? "active" : ""}`}>
            {t.text}
          </a>
        ))}
      </div>
    </nav>
  );
}
