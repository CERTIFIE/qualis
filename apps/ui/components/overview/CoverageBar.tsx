import { fPct } from "@/lib/format";

export function CoverageBar({ label, pct, detail }: { label: string; pct: number | null; detail: string }) {
  return (
    <div>
      <div className="flex justify-between text-[13px]">
        <span>{label}</span>
        <b className="tabular font-medium">{fPct(pct)}</b>
      </div>
      <div className="bar mt-1.5">
        <i style={{ width: `${pct ?? 0}%` }} />
      </div>
      <div className="tabular mt-1 text-xs text-faint">{detail}</div>
    </div>
  );
}
