import type { ReactNode } from "react";

/** The name of what the page shows, with the small buttons beside it. */
export function PageTitle({ children }: { children: ReactNode }) {
  return (
    <h1 className="flex items-center gap-2.5 text-[22px] leading-[1.2] font-medium tracking-[-0.015em] phone:text-[20px]">
      {children}
    </h1>
  );
}
