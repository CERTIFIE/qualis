"use client";

import type { ReactNode } from "react";
import { ClassNames } from "@/lib/class-names";
import { useFloating } from "./lib/use-floating";

/** As wide as the page at the top, with its content on the page's column; floating, a translucent pill. */
const BAR = ClassNames.join(
  "mx-auto flex h-14 max-w-full items-center gap-7 border border-transparent border-b-line bg-white/92 px-[max(24px,calc((100%-1280px)/2+24px))] backdrop-blur-[8px] phone:gap-3",
  "transition-[max-width,height,padding,border-radius,border-color,background-color,box-shadow,backdrop-filter,-webkit-backdrop-filter] duration-(--dur) ease-smooth motion-reduce:transition-none",
  "group-data-floating/header:h-11 group-data-floating/header:max-w-[min(920px,calc(100%-24px))] group-data-floating/header:rounded-[999px] group-data-floating/header:border-white/75 group-data-floating/header:bg-white/55 group-data-floating/header:pr-1.5 group-data-floating/header:pl-[18px]",
  "group-data-floating/header:shadow-[0_10px_30px_rgb(20_20_15/0.12),0_1px_3px_rgb(20_20_15/0.08),inset_0_1px_0_rgb(255_255_255/0.9),inset_0_-1px_0_rgb(0_0_0/0.04),0_0_0_0.5px_rgb(0_0_0/0.08)] group-data-floating/header:backdrop-blur-[18px] group-data-floating/header:backdrop-saturate-[180%]",
  "phone:px-4 phone:group-data-floating/header:px-4",
);

/**
 * The page header: a full-width bar at the top of the page, a floating glass pill once the page scrolls. Its
 * width, height, corners, glass and shadow change together, and the header keeps its 56 px, so the page never shifts.
 */
export function SiteHeader({ children }: { children: ReactNode }) {
  const floating = useFloating();

  return (
    <header
      className="group/header sticky top-0 z-40 h-14 transition-[padding] duration-(--dur) ease-smooth data-floating:pt-2 motion-reduce:transition-none"
      data-floating={floating || undefined}
    >
      <div className={BAR}>{children}</div>
    </header>
  );
}
