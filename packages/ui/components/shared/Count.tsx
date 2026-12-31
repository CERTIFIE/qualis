import type { ReactNode } from "react";
import { ClassNames } from "@/lib/class-names";

/** A number beside the name of a tab or of a choice. */
export function Count({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={ClassNames.join("font-mono text-[10px] text-faint", className)}>{children}</span>;
}
