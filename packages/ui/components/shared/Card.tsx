import type { ReactNode } from "react";
import { ClassNames } from "@/lib/class-names";
import { Looks } from "./lib/looks";

/** A part of the page in a box of its own. */
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div data-slot="card" className={ClassNames.join(Looks.CARD, className)}>
      {children}
    </div>
  );
}
