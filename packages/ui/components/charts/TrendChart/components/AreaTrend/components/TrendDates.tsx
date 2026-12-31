import { Geometry } from "@/lib/geometry";
import { TrendSeries } from "@/lib/trend-series";

/** Dates shown at most under the large chart. */
const LIMIT = 8;

/** Under its point; the first and the last against the edges, to stay inside the chart. */
function placeOf(index: number, series: TrendSeries) {
  if (series.last > 0 && index === 0) {
    return { ...Geometry.of({ left: 0 }) };
  }

  if (series.last > 0 && index === series.last) {
    return { ...Geometry.of({ right: 0 }) };
  }

  return { className: "transform-[translateX(-50%)]", ...Geometry.of({ left: `${series.x(index)}%` }) };
}

/** The dates under the large chart. */
export function TrendDates({ series }: { series: TrendSeries }) {
  return (
    <div
      data-slot="trend-dates"
      className="relative mt-1.5 h-4 font-mono text-[10px] text-faint *:absolute *:top-0 *:whitespace-nowrap"
      aria-hidden
    >
      {TrendSeries.labelled(series.last + 1, LIMIT).map((index) => (
        <span key={index} {...placeOf(index, series)}>
          {series.day(index)}
        </span>
      ))}
    </div>
  );
}
