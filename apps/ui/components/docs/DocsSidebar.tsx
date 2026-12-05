"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, ChevronDown } from "@/components/icons";
import type { DocsNav } from "@/lib/docs";
import { useIndicator, GROUP_ICONS, isActive } from "@/components/docs/nav";

export function DocsSidebar({ nav }: { nav: DocsNav }) {
  const t = useTranslations("docs");
  const pathname = usePathname();
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const box = useIndicator(list, '[aria-current="page"]', [pathname]);

  useEffect(() => setOpen(false), [pathname]);

  return (
    <aside className="dside" data-open={open || undefined}>
      <button type="button" className="dside-toggle" aria-expanded={open} aria-controls="docs-nav" onClick={() => setOpen((v) => !v)}>
        {t("menu")}
        <ChevronDown aria-hidden />
      </button>
      <div className="dside-fold">
        <div className="dside-in" id="docs-nav" ref={list}>
          {box && <span className="dside-ind" style={{ transform: `translateY(${box.top}px)`, height: box.height }} aria-hidden />}
          <div className="label dside-ver">{t("version", { version: nav.version })}</div>
          {nav.groups.map((g) => {
            const GroupIcon = GROUP_ICONS[g.icon] ?? BookOpen;

            return (
              <div key={g.title} className="dside-grp">
                <div className="dside-gt">
                  <GroupIcon aria-hidden />
                  {g.title}
                </div>
                {g.items.map((item) => (
                  <Link key={item.href} href={item.href} className="dside-a" aria-current={isActive(item.href, pathname) ? "page" : undefined}>
                    {item.title}
                  </Link>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
