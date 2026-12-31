import type { ReactNode } from "react";
import { Looks } from "@/components/shared/lib/looks";

/** Some lines of the rail under a title. */
export function RailGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-[3px] pb-4 phone:contents">
      <div className={`${Looks.LABEL} truncate px-[9px] pt-0.5 pb-1.5 text-[11.5px] text-faint phone:hidden`}>
        {title}
      </div>
      {children}
    </div>
  );
}
