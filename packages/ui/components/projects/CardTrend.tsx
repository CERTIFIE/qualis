import type { ReactNode } from "react";
import { Looks } from "@/components/shared/lib/looks";

/** The history of the issues, under the numbers of a card. */
export function CardTrend({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="border-t border-line px-5 pt-3.5 pb-4 phone:px-4">
      <div className={`${Looks.LABEL} text-[10px] text-faint`}>{label}</div>
      {children}
    </div>
  );
}
