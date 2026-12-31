import type { ReactNode } from "react";
import { Looks } from "./lib/looks";
import { PanelLooks } from "./lib/panel-looks";

/** A part of the panel beside the source. */
export function PanelSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={PanelLooks.SECTION}>
      <h3 className={`${Looks.LABEL} mb-2 text-[11px] font-normal text-faint`}>{title}</h3>
      {children}
    </div>
  );
}
