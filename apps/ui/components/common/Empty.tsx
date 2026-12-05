import type { ReactNode } from "react";
import { type Icon } from "@/components/icons";

export function Empty({ icon: Icon, title, children }: { icon: Icon; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-ic">
        <Icon aria-hidden strokeWidth={1.75} />
      </div>
      <b className="t">{title}</b>
      {children && <p>{children}</p>}
    </div>
  );
}
