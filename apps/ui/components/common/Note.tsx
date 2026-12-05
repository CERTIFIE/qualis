import type { ReactNode } from "react";
import { Info, type Icon } from "@/components/icons";
import { cx } from "@/components/ui";

export function Note({ children, warn, icon: Icon = Info }: { children: ReactNode; warn?: boolean; icon?: Icon }) {
  return (
    <div className={cx("note", warn && "warn")}>
      <Icon aria-hidden strokeWidth={1.75} />
      <span>{children}</span>
    </div>
  );
}
