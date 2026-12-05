import type { ReactNode } from "react";
import { cx } from "@/components/ui";

export function Badge({ children, className, title }: { children: ReactNode; className?: string; title?: string }) {
  return (
    <span className={cx("badge", className)} title={title}>
      {children}
    </span>
  );
}
