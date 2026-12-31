import type { ReactNode } from "react";
import { Looks } from "@/components/shared/lib/looks";

/** A part of the numbers of a card under its label. */
export function CardMetric({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <div className={`${Looks.LABEL} text-[10px] whitespace-nowrap text-faint`}>{label}</div>
      {children}
    </div>
  );
}
