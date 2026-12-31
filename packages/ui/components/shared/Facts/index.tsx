import { ClassNames } from "@/lib/class-names";
import type { FactsProps } from "./types/facts-props";

/** What every fact looks like. `:where` lets a class of its value win over it. */
const ROWS = ClassNames.join(
  "[&>div]:grid [&>div]:gap-3 [&>div]:border-b [&>div]:border-line [&>div]:py-2.5 [&>div]:text-[13.5px] [&>div:last-child]:border-b-0",
  "phone:[&>div]:grid-cols-1 phone:[&>div]:gap-0.5",
  "[&_dt]:pt-0.5 [&_dt]:font-mono [&_dt]:text-[11px] [&_dt]:tracking-label [&_dt]:text-faint [&_dt]:uppercase",
  "[:where(&_dd)]:min-w-0 [:where(&_dd)]:wrap-anywhere",
);

/** Names and values, one under the other. */
export function Facts({ children, isNarrow, className }: FactsProps) {
  return (
    <dl
      className={ClassNames.join(
        ROWS,
        isNarrow ? "[&>div]:grid-cols-[120px_minmax(0,1fr)]" : "[&>div]:grid-cols-[160px_1fr]",
        className,
      )}
    >
      {children}
    </dl>
  );
}
