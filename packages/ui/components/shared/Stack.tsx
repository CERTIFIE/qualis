import { ClassNames } from "@/lib/class-names";
import { Geometry } from "@/lib/geometry";
import type { StackRow } from "./types/stack-row";
import { useI18n } from "#i18n";

/** Stacked bar plus legend; the legend carries identity (label and value), never colour alone. */
export function Stack({ rows, total, label }: { rows: StackRow[]; total: number; label: string }) {
  const { format } = useI18n();
  const spoken = rows.map((r) => `${r.text} ${r.value}`).join(", ");

  return (
    <>
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-[3px]">
        <span className="sr-only">{`${label}: ${spoken}`}</span>
        {rows
          .filter((r) => r.value > 0)
          .map((r) => (
            <i
              key={r.key}
              className={`block h-full min-w-[3px] ${r.color}`}
              {...Geometry.of({ flex: `${r.value} 1 0` })}
              title={`${r.text}: ${format.integer(r.value)}`}
            />
          ))}
      </div>
      <ul className="mt-3.5 border-t border-line">
        {rows.map((r) => (
          <li
            key={r.key}
            className={ClassNames.join(
              "grid grid-cols-[8px_1fr_auto_52px] items-center gap-2.5 border-b border-line py-[7px] text-[13px] text-muted",
              !r.value && "opacity-50",
            )}
          >
            <span className={`size-2 ${r.color}`} />
            <span className="inline-flex items-center gap-1.5 [&_svg]:size-3">{r.label}</span>
            <span className="text-right text-fg tabular-nums">{format.integer(r.value)}</span>
            <span className="text-right font-mono text-[12px] text-faint tabular-nums">
              {total ? format.percent((r.value / total) * 100) : ""}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
