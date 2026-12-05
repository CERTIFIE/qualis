"use client";

import { useLayoutEffect, useState } from "react";
import { BookOpen, ChartDots, ListCheck, Rocket, type Icon } from "@/components/icons";

/** Icons of the sidebar groups, by their Tabler name in the generated navigation. */
export const GROUP_ICONS: Record<string, Icon> = { rocket: Rocket, "chart-dots": ChartDots, "list-check": ListCheck, "book-2": BookOpen };

/** The item of the sidebar a path belongs to: itself, or the page above it (a rule belongs to its plugin's list). */
export function isActive(href: string, pathname: string): boolean {
  if (href === pathname || (href === "/docs" && pathname === "/docs/index")) {
    return true;
  }

  return href !== "/docs" && href !== "/docs/rules/index" && pathname.startsWith(`${href}/`);
}

/**
 * Moves an indicator onto the active element of a list: it slides to the new item instead of jumping.
 * `selector` finds the active element inside `list`; `deps` re-measure it.
 */
export function useIndicator(list: React.RefObject<HTMLElement | null>, selector: string, deps: unknown[]) {
  const [box, setBox] = useState<{ top: number; height: number } | null>(null);

  useLayoutEffect(() => {
    const el = list.current?.querySelector<HTMLElement>(selector);

    setBox(el ? { top: el.offsetTop, height: el.offsetHeight } : null);
  }, deps);

  return box;
}
