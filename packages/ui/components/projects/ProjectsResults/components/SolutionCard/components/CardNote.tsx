import type { ReactNode } from "react";
import { Info } from "@/lib/icons";

/** What the numbers of the card are made of. */
export function CardNote({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 px-5 pb-3 text-[11.5px] text-faint phone:px-4">
      <Info className="size-[13px]" aria-hidden />
      <span>{children}</span>
    </div>
  );
}
