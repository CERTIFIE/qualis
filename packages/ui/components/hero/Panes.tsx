import type { ReactNode } from "react";
import { NothingChosen } from "./NothingChosen";

/**
 * A list and, beside it, the details of what was chosen in it. Without room for both, the details take the place of the
 * list; until something is chosen, an empty place says what to do.
 */
export function Panes({ children, detail }: { children: ReactNode; detail: ReactNode }) {
  return (
    <div
      data-open={detail ? true : undefined}
      className="group/panes grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] items-start gap-3.5 laptop:grid-cols-1"
    >
      <div className="min-w-0 laptop:group-data-open/panes:hidden">{children}</div>
      {detail ?? <NothingChosen />}
    </div>
  );
}
