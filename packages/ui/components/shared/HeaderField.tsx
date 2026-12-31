import type { ReactNode } from "react";
import { Looks } from "./lib/looks";

/** A header field: a label above its control, like the analysis select. */
export function HeaderField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <span className={`${Looks.LABEL} text-[10px] text-faint`}>{label}</span>
      {children}
    </div>
  );
}
