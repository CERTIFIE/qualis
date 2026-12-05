import type { ReactNode } from "react";
import { fInt } from "@/lib/format";

export interface StackRow {
  key: string;
  label: ReactNode;
  text: string;
  value: number;
  color: string;
}

/** Stacked bar plus legend; the legend carries identity (label and value), never colour alone. */
export function Stack({ rows, total, label }: { rows: StackRow[]; total: number; label: string }) {
  return (
    <>
      <div className="stack" role="img" aria-label={`${label}: ${rows.map((r) => `${r.text} ${r.value}`).join(", ")}`}>
        {rows
          .filter((r) => r.value > 0)
          .map((r) => (
            <i key={r.key} style={{ flex: `${r.value} 1 0`, background: r.color }} title={`${r.text}: ${fInt(r.value)}`} />
          ))}
      </div>
      <ul className="stack-legend">
        {rows.map((r) => (
          <li key={r.key} className={r.value ? undefined : "zero"}>
            <span className="sw" style={{ background: r.color }} />
            <span className="nm">{r.label}</span>
            <span className="v">{fInt(r.value)}</span>
            <span className="p">{total ? `${((r.value / total) * 100).toFixed(1)}%` : ""}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
