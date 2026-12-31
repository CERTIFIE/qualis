import type { ReactNode } from "react";
import { Looks } from "./lib/looks";

/** Where the page is, above its title. */
export function Trail({ children }: { children: ReactNode }) {
  return (
    <div
      className={`${Looks.LABEL} mb-2 flex flex-wrap items-center gap-1.5 text-[10.5px] text-faint [&_a:hover]:text-fg`}
    >
      {children}
    </div>
  );
}
