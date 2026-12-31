import type { ReactNode } from "react";
import { ClassNames } from "@/lib/class-names";

/** What every cell looks like. `:where` lets a class of a cell win over it. */
const CELLS = ClassNames.join(
  "[:where(&_th)]:border-b [:where(&_th)]:border-line [:where(&_th)]:bg-soft [:where(&_th)]:px-3.5 [:where(&_th)]:py-2 [:where(&_th)]:text-left [:where(&_th)]:font-mono [:where(&_th)]:text-[11px] [:where(&_th)]:font-normal [:where(&_th)]:tracking-[0.06em] [:where(&_th)]:whitespace-nowrap [:where(&_th)]:text-muted [:where(&_th)]:uppercase",
  "[:where(&_td)]:border-b [:where(&_td)]:border-line [:where(&_td)]:px-3.5 [:where(&_td)]:py-2.5 [:where(&_td)]:align-middle [:where(&_td)]:whitespace-nowrap [:where(&_td)]:text-muted",
  "[&_tbody_tr:hover_td]:bg-soft [&_tbody_tr:last-child_td]:border-b-0 [&_td_b]:font-medium [&_td_b]:text-fg",
);

/** A table as wide as its card, which scrolls in it when it has no room. */
export function DataTable({ children }: { children: ReactNode }) {
  return (
    <div className="relative overflow-x-auto">
      <table className={`w-full border-collapse text-[13.5px] ${CELLS}`}>{children}</table>
    </div>
  );
}
