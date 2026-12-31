import { useLayoutEffect, useRef, useState } from "react";
import { ToneColors } from "@/components/shared/lib/tone-colors";
import { Geometry } from "@/lib/geometry";
import type { TrendReadoutProps } from "./types/trend-readout-props";
import { useI18n } from "#i18n";

/** Where the read-out goes: beside its point, on the side with more room, or against the opposite edge. */
function placeOf(x: number, pinned: boolean) {
  if (x <= 50) {
    return pinned ? { right: 0 } : { left: `calc(${x}% + 10px)` };
  }

  return pinned ? { left: 0 } : { right: `calc(${100 - x}% + 10px)` };
}

/** The date, the value and the change of one analysis, beside its point. Rendered anew for each analysis (its key). */
export function TrendReadout({ series, index, better }: TrendReadoutProps) {
  const { t, format } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(false);
  const point = series.points[index];
  const change = series.change(index, better);

  // Narrow charts: when the read-out does not fit beside the point, it is pinned to the opposite edge.
  useLayoutEffect(() => {
    const el = box.current;
    const width = el?.parentElement?.clientWidth ?? 0;

    if (el && (el.offsetLeft < 0 || el.offsetLeft + el.offsetWidth > width)) {
      setPinned(true);
    }
  }, []);

  return (
    <div
      ref={box}
      data-slot="trend-readout"
      className="pointer-events-none absolute top-0 z-3 grid max-w-full overflow-hidden rounded-md border border-line-strong bg-bg px-2 py-[3px] text-[11px] leading-[1.3] whitespace-nowrap text-fg shadow-[0_6px_16px_-10px_rgb(0_0_0/0.3)]"
      {...Geometry.of(placeOf(series.x(index), pinned))}
    >
      <b className="text-[13px] font-medium tabular-nums">{series.value(index)}</b>
      <span className="text-muted">{point && format.date(point.date)}</span>
      <span className={`font-mono text-[10.5px] ${ToneColors.TEXT[change.tone]}`} data-tone={change.tone}>
        {change.text}
        {point?.failed && ` · ${t("history.gateFailed")}`}
      </span>
    </div>
  );
}
