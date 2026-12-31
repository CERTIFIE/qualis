import type { ReactNode } from "react";
import { Info, type Icon } from "@/lib/icons";
import { ClassNames } from "@/lib/class-names";
import { Looks } from "./lib/looks";

export function Note({ children, warn, icon: Icon = Info }: { children: ReactNode; warn?: boolean; icon?: Icon }) {
  return (
    <div
      className={ClassNames.join(
        "flex items-start gap-2.5 rounded-lg border border-l-2 border-line px-3.5 py-2.5 text-[13px] text-muted",
        warn ? "border-l-warning bg-bg" : "border-l-accent bg-accent-soft/40",
        Looks.CODE_INSIDE,
      )}
    >
      <Icon className={`mt-0.5 size-3.5 ${warn ? "text-warning" : "text-faint"}`} aria-hidden strokeWidth={1.75} />
      <span>{children}</span>
    </div>
  );
}
