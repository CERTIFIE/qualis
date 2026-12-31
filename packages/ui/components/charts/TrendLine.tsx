import { Trend } from "@/lib/trend";
import type { TrendSeries } from "@/lib/trend-series";

/** The line of a trend chart with its light fill, above the baseline. A single analysis has no line. */
export function TrendLine({ series: { line, flat, last } }: { series: TrendSeries }) {
  const base = Trend.HEIGHT - 0.5;

  return (
    <svg
      className="absolute inset-0 size-full overflow-visible"
      viewBox={`0 0 100 ${Trend.HEIGHT}`}
      preserveAspectRatio="none"
      aria-hidden
    >
      <line className="stroke-line stroke-1" x1={0} x2={100} y1={base} y2={base} vectorEffect="non-scaling-stroke" />
      {last > 0 && (
        <>
          {!flat && (
            <path className="fill-accent/8 stroke-none" d={`${line} L100,${Trend.HEIGHT} L0,${Trend.HEIGHT} Z`} />
          )}
          <path
            className="fill-none stroke-accent stroke-[1.5] [stroke-linecap:round] [stroke-linejoin:round]"
            d={line}
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}
    </svg>
  );
}
