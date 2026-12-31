import type { ReactNode } from "react";
import { Looks } from "./lib/looks";

/** A fact in small capitals; code in it, a path or a commit, keeps its case and is cut when it is too long. */
export function Chip({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <span
      className={`${Looks.LABEL} inline-flex max-w-full min-w-0 items-center gap-[5px] rounded-sm border-[0.5px] border-line-strong px-2 py-0.5 text-[10px] whitespace-nowrap text-muted [&_code]:max-w-80 [&_code]:min-w-0 [&_code]:truncate [&_code]:tracking-normal [&_code]:normal-case [&_svg]:size-3`}
      title={title}
    >
      {children}
    </span>
  );
}
