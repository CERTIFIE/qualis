"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useProjectSlug } from "./useProjectSlug";

export function HeaderNav() {
  const t = useTranslations("layout.nav");
  const pathname = usePathname();
  const slug = useProjectSlug();
  const onRules = /^\/p\/[^/]+\/rules/.test(pathname);
  const onDocs = pathname === "/docs" || pathname.startsWith("/docs/");
  const nav = useRef<HTMLElement>(null);
  // The underline of the current tab slides to the next one instead of jumping.
  const [bar, setBar] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const el = nav.current?.querySelector<HTMLElement>('[aria-current="page"]');

    setBar(el ? { left: el.offsetLeft, width: el.offsetWidth } : null);
  }, [pathname, slug]);

  return (
    <nav className="nav" aria-label={t("label")} ref={nav}>
      <Link href="/" aria-current={!onRules && !onDocs ? "page" : undefined}>
        {t("projects")}
      </Link>
      {slug && (
        <Link href={`/p/${encodeURIComponent(slug)}/rules`} aria-current={onRules ? "page" : undefined}>
          {t("rules")}
        </Link>
      )}
      <Link href="/docs" aria-current={onDocs ? "page" : undefined}>
        {t("docs")}
      </Link>
      {bar && <span className="nav-bar" style={{ transform: `translateX(${bar.left}px)`, width: bar.width }} aria-hidden />}
    </nav>
  );
}
