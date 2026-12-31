import type { ReactNode } from "react";
import { Looks } from "./lib/looks";

/** The label above a part of a card. */
export function SectionLabel({ children }: { children: ReactNode }) {
  return <div className={`${Looks.LABEL} mb-3 text-[11px] text-faint`}>{children}</div>;
}
