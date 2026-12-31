import type { ReactNode } from "react";
import { StaleDot } from "@/components/shared/StaleDot";

/** Says that something is behind its branch; the title says how. */
export function StaleBadge({ title, children }: { title: string; children: ReactNode }) {
  return (
    <span
      className="ml-auto inline-flex min-w-0 flex-none items-center gap-1.5 rounded-full border-[0.5px] border-warning/32 bg-warning-soft py-0.5 pr-[9px] pl-[7px] font-mono text-[10.5px] tracking-[0.04em] whitespace-nowrap text-warning"
      title={title}
    >
      <StaleDot />
      {children}
    </span>
  );
}
