import type { ReactNode } from "react";

/** The last line of a card: its folder and how fresh its analysis is. */
export function CardFoot({ children }: { children: ReactNode }) {
  return (
    <div className="mt-auto flex items-center justify-between gap-3 border-t border-line px-5 py-2.5 text-[12px] text-faint phone:px-4 [&_svg]:size-3">
      {children}
    </div>
  );
}
