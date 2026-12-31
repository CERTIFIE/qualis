"use client";

import { BookOpen, ChartScatter, ChevronDown, ListChecks, Rocket, SquareTerminal, type LucideIcon } from "lucide-react";
import { useRef, useState } from "react";
import type { DocsNav } from "../types/docs-data.ts";
import { useDocsHost } from "../lib/docs-context.tsx";
import { useIndicator } from "../lib/use-indicator.ts";

/** The icon of a navigation group, by its name in the navigation data. */
function groupIcon(name: string): LucideIcon {
  const icons: Record<string, LucideIcon> = {
    rocket: Rocket,
    "terminal-2": SquareTerminal,
    "chart-dots": ChartScatter,
    "list-check": ListChecks,
  };

  return icons[name] ?? BookOpen;
}

/** Whether a navigation item is the current page, or the page above it (a rule belongs to its plugin's list). */
function isCurrent(item: string, current: string): boolean {
  return item === current || (item !== "index" && item !== "rules/index" && current.startsWith(`${item}/`));
}

/**
 * The navigation of the documentation: its groups and pages, the current one marked. On narrow screens it folds
 * behind a "Documentation menu" button.
 */
export function DocsSidebar({ nav, current, version }: { nav: DocsNav; current: string; version: string }) {
  const {
    links,
    Link,
    looks,
    i18n: { t },
  } = useDocsHost();
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const indicator = useIndicator(list, '[aria-current="page"]', current);
  // A new page closes the menu (adjusted while rendering, not in an effect).
  const [openedOn, setOpenedOn] = useState(current);

  if (openedOn !== current) {
    setOpenedOn(current);
    setOpen(false);
  }

  return (
    <aside className={looks.sidebar} data-open={open || undefined}>
      <button
        type="button"
        className={looks.sidebarButton}
        aria-expanded={open}
        aria-controls="docs-nav"
        onClick={() => setOpen((v) => !v)}
      >
        {t("page.menu")}
        <ChevronDown aria-hidden />
      </button>
      <div className={looks.sidebarFold}>
        <div className={looks.sidebarList} id="docs-nav" ref={list}>
          <span ref={indicator} className={looks.sidebarIndicator} hidden aria-hidden />
          <div className={looks.version}>{t("page.version", { version })}</div>
          {nav.stableUrl && (
            <a className={looks.stableLink} href={nav.stableUrl}>
              {t("page.stable")}
            </a>
          )}
          {nav.groups.map((g) => {
            const GroupIcon = groupIcon(g.icon);

            return (
              <div key={g.title} className={looks.navGroup}>
                <div className={looks.navTitle}>
                  <GroupIcon aria-hidden />
                  {g.title}
                </div>
                {g.items.map((item) => (
                  <Link
                    key={item.slug}
                    href={links.page(item.slug)}
                    className={looks.navLink}
                    aria-current={isCurrent(item.slug, current) ? "page" : undefined}
                  >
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
