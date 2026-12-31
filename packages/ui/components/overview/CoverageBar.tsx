import { Geometry } from "@/lib/geometry";
import { useI18n } from "#i18n";

/** A part of the coverage as a bar; the percentage is null when nothing had to be covered. */
export function CoverageBar({ label, pct, detail }: { label: string; pct: number | null; detail: string }) {
  const { format } = useI18n();

  return (
    <div>
      <div className="flex justify-between text-[13px]">
        <span>{label}</span>
        <b className="tabular-nums font-medium">{format.percent(pct)}</b>
      </div>
      <div className="mt-1.5 h-1 overflow-hidden rounded-xs bg-line">
        <i className="block h-full bg-fg" {...Geometry.of({ width: `${pct ?? 0}%` })} />
      </div>
      <div className="tabular-nums mt-1 text-xs text-faint">{detail}</div>
    </div>
  );
}
