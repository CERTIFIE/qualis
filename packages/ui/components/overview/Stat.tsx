import type { ReactNode } from "react";
import { Looks } from "@/components/shared/lib/looks";

/** A small number with its label and a line under it. */
export function Stat({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  return (
    <div>
      <div className={`${Looks.LABEL} text-[10.5px] text-faint`}>{label}</div>
      <div className="mt-0.5 text-[22px] tracking-[-0.02em] tabular-nums">{value}</div>
      <div className="text-[12px] text-faint">{children}</div>
    </div>
  );
}
