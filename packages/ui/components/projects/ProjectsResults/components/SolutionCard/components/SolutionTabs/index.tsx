"use client";

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { FavMark } from "@/components/favorites/FavMark";
import { Geometry } from "@/lib/geometry";
import type { SolutionTab } from "./types/solution-tab";
import { TabKeys } from "./lib/tab-keys";
import { useI18n } from "#i18n";

const GATE = {
  failed: { dot: "bg-danger", text: "solution.tabFailed" },
  passed: { dot: "bg-good", text: "solution.tabPassed" },
  none: { dot: "bg-line-strong", text: "solution.tabNone" },
} as const;

/** The sheet behind the name of the tab chosen, joined to the card under it. */
const SHEET =
  "absolute top-0 -bottom-px left-0 z-1 bg-bg shadow-[inset_0_2px_var(--accent)] transition-[transform,width] duration-(--dur) ease-smooth motion-reduce:transition-none";
const TAB =
  "relative z-2 flex h-[34px] flex-none items-center gap-1.5 border-b border-line px-3.5 text-[12px] whitespace-nowrap text-muted not-first:border-l hover:text-fg focus-visible:-outline-offset-4 aria-selected:border-b-transparent aria-selected:text-fg phone:h-11";

/** The card of a solution as a file with tabs: the whole solution, then each of its projects. */
export function SolutionTabs({ label, tabs }: { label: string; tabs: SolutionTab[] }) {
  const { t } = useI18n();
  const [current, setCurrent] = useState(0);
  const [sheet, setSheet] = useState({ left: 0, width: 0 });
  const bar = useRef<HTMLDivElement>(null);
  const id = useId();
  // A project may leave the solution while its tab is open.
  const shown = Math.min(current, tabs.length - 1);

  useLayoutEffect(() => {
    const tab = bar.current?.querySelector<HTMLElement>('[aria-selected="true"]');

    if (tab) {
      setSheet({ left: tab.offsetLeft, width: tab.offsetWidth });
    }
  }, [shown, tabs.length]);

  const choose = (index: number) => {
    setCurrent(index);
    const tab = bar.current?.querySelectorAll<HTMLElement>("[role=tab]")[index];

    tab?.focus({ preventScroll: true });
    tab?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const next = TabKeys.next(e.key, shown, tabs.length);

    if (next !== null) {
      e.preventDefault();
      choose(next);
    }
  };

  return (
    <div data-slot="solution" className="flex min-w-0 flex-col">
      <div
        ref={bar}
        role="tablist"
        aria-label={label}
        className="relative z-1 -mb-px flex max-w-[calc(100%-12px)] self-start overflow-x-auto overflow-y-hidden rounded-t-card border border-b-0 border-line bg-soft [scrollbar-width:none]"
      >
        <i className={SHEET} {...Geometry.of({ transform: `translateX(${sheet.left}px)`, width: sheet.width })} />
        {tabs.map((tab, i) => {
          const look = tab.gate && GATE[tab.gate];

          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`${id}-${i}`}
              aria-selected={i === shown}
              aria-controls={`${id}-panel`}
              tabIndex={i === shown ? 0 : -1}
              className={TAB}
              onClick={() => choose(i)}
              onKeyDown={onKeyDown}
            >
              {look && <i className={`size-[7px] rounded-full ${look.dot}`} aria-hidden />}
              {tab.name}
              {look && <span className="sr-only">{`, ${t(look.text)}`}</span>}
              {tab.id && <FavMark projectKey={tab.id} />}
            </button>
          );
        })}
      </div>
      <div
        key={tabs[shown]?.id}
        role="tabpanel"
        id={`${id}-panel`}
        aria-labelledby={`${id}-${shown}`}
        className="flex flex-1 flex-col"
      >
        {tabs[shown]?.panel}
      </div>
    </div>
  );
}
