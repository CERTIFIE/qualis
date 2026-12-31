import type { ReactNode } from "react";

/** Four tiles as the cells of one card. */
export function JoinedTiles({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-4 gap-px bg-line laptop:grid-cols-2 [&>[data-slot=tile]]:rounded-none [&>[data-slot=tile]]:border-0 [&>a[data-slot=tile]]:transform-none [&>a[data-slot=tile]]:shadow-none [&>a[data-slot=tile]]:hover:bg-soft">
      {children}
    </div>
  );
}
