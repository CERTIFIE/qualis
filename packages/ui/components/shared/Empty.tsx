import type { ReactNode } from "react";
import type { Icon } from "@/lib/icons";
import { Looks } from "./lib/looks";

/** What a card or a page shows when there is nothing to list, and why. */
export function Empty({ icon: Icon, title, children }: { icon: Icon; title: string; children?: ReactNode }) {
  return (
    <div className={`px-[22px] py-9 text-center text-[13.5px] text-muted ${Looks.CODE_INSIDE}`}>
      <div className="mx-auto mb-3.5 grid size-11 place-items-center rounded-lg border border-line-strong bg-soft text-faint [&_svg]:size-5">
        <Icon aria-hidden strokeWidth={1.75} />
      </div>
      <b className="mb-1.5 block text-[15px] font-medium text-fg">{title}</b>
      {children && <p className="mx-auto max-w-[480px] leading-[1.65]">{children}</p>}
    </div>
  );
}
