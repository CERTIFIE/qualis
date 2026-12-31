import type { ReactNode } from "react";
import { ClassNames } from "@/lib/class-names";

/** The column of the page: as wide as the theme says, with room at its sides. */
export function PageWidth({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={ClassNames.join("mx-auto max-w-(--page-width) px-6 phone:px-4", className)}>{children}</div>;
}
