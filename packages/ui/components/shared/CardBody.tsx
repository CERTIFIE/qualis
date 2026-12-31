import type { ReactNode } from "react";
import { ClassNames } from "@/lib/class-names";

/** What a card holds under its header, with room around. */
export function CardBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={ClassNames.join("p-4 phone:p-3.5", className)}>{children}</div>;
}
