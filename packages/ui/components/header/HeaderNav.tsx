"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { Geometry } from "@/lib/geometry";
import { usePlace } from "./lib/use-place";
import { useI18n } from "#i18n";

const TAB =
  "inline-flex items-center font-mono text-[11px] tracking-[0.08em] text-faint uppercase transition-[color] hover:text-fg aria-[current=page]:text-fg";

export function HeaderNav() {
  const { t } = useI18n();
  const { pathname, slug, onRules, onDocs } = usePlace();
  const nav = useRef<HTMLElement>(null);
  // The underline of the current tab slides to the next one instead of jumping.
  const [bar, setBar] = useState<{ left: number; width: number } | null>(null);
  const current = (here: boolean) => (here ? "page" : undefined);

  useLayoutEffect(() => {
    const tab = nav.current?.querySelector<HTMLElement>('[aria-current="page"]');

    setBar(tab ? { left: tab.offsetLeft, width: tab.offsetWidth } : null);
  }, [pathname, slug]);

  return (
    <nav className="relative flex gap-5 self-stretch laptop:hidden" aria-label={t("page.navigation")} ref={nav}>
      <Link href="/" className={TAB} aria-current={current(!onRules && !onDocs)}>
        {t("page.projects")}
      </Link>
      {slug && (
        <Link href={`/p/${encodeURIComponent(slug)}/rules`} className={TAB} aria-current={current(onRules)}>
          {t("page.rules")}
        </Link>
      )}
      <Link href="/docs" className={TAB} aria-current={current(onDocs)}>
        {t("page.docs")}
      </Link>
      {bar && (
        <span
          className="absolute -bottom-px left-0 h-px bg-fg transition-[transform,width] duration-(--dur) ease-smooth motion-reduce:transition-none"
          {...Geometry.of({ transform: `translateX(${bar.left}px)`, width: bar.width })}
          aria-hidden
        />
      )}
    </nav>
  );
}
