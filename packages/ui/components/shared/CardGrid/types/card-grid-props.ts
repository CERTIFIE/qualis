import type { ReactNode } from "react";

/** Props of CardGrid. */
export interface CardGridProps {
  children: ReactNode;
  /** How many columns, or the share of each, on a wide page; narrower ones have fewer. */
  columns: "2" | "4" | "7-5" | "2-1-1" | "main-side";
  className?: string;
}
