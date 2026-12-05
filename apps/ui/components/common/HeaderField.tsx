import type { ReactNode } from "react";

/** A header field: a label above its control, like the analysis select. */
export function HeaderField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="hd-field">
      <span className="label text-[10px]">{label}</span>
      {children}
    </div>
  );
}
