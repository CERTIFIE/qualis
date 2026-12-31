import { ClassNames } from "@/lib/class-names";
import type { CardGridProps } from "./types/card-grid-props";

const COLUMNS: Readonly<Record<CardGridProps["columns"], string>> = {
  "2": "grid-cols-2 tablet:grid-cols-1",
  "4": "grid-cols-4 laptop:grid-cols-2",
  "7-5": "grid-cols-[minmax(0,7fr)_minmax(0,5fr)] laptop:grid-cols-1",
  "2-1-1": "grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] laptop:grid-cols-1",
  "main-side": "lg:grid-cols-[minmax(0,1fr)_360px]",
};

/** Cards side by side. */
export function CardGrid({ children, columns, className }: CardGridProps) {
  return <div className={ClassNames.join("grid gap-3.5 phone:gap-2.5", COLUMNS[columns], className)}>{children}</div>;
}
