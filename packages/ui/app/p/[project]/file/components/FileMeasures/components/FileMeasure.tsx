import type { ReactNode } from "react";
import { Looks } from "@/components/shared/lib/looks";

export function FileMeasure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-md border border-line px-3.5 py-3">
      <div className={`${Looks.LABEL} truncate text-[10.5px] text-faint`} title={label}>
        {label}
      </div>
      <div className="mt-0.5 flex items-center gap-1.5 text-[18px] tracking-[-0.02em] whitespace-nowrap tabular-nums">
        {children}
      </div>
    </div>
  );
}
