import { ClassNames } from "@/lib/class-names";
import { Geometry } from "@/lib/geometry";
import type { TrendPlotProps } from "./types/trend-plot-props";
import { TrendLine } from "@/components/charts/TrendLine";
import { TrendReadout } from "@/components/charts/TrendReadout";
import { useI18n } from "#i18n";

/** The highest and the lowest value, at the left of the large chart. */
const LIMIT = "pointer-events-none absolute left-0 z-1 bg-bg/80 pr-1 font-mono text-[10px] text-faint";
/** A mark centred on its point. */
const MARK = "pointer-events-none absolute z-2 rounded-full transform-[translate(-50%,-50%)]";
const DOT = `${MARK} bg-accent shadow-[0_0_0_2px_var(--bg)]`;

function heightOf(big: boolean, inCard: boolean): string {
  if (big) {
    return "h-[180px]";
  }

  return inCard ? "h-14" : "h-[50px]";
}

/** The line with its marks: the failed quality gates, the latest analysis at rest, the one read otherwise. */
export function TrendPlot({ ref, series, index, better, big, inCard }: TrendPlotProps) {
  const { t } = useI18n();

  return (
    <div ref={ref} data-slot="trend-plot" className={ClassNames.join("relative", heightOf(big, inCard))}>
      {big && (
        <>
          <span className={`${LIMIT} top-0`}>{series.range.highest}</span>
          <span className={`${LIMIT} bottom-0.5`}>{series.range.lowest}</span>
        </>
      )}
      <TrendLine series={series} />
      {series.points.map(
        (p, i) =>
          p.failed && (
            <i
              key={`${p.date} ${i}`}
              className={`${MARK} size-1.5 border-[1.5px] border-danger bg-bg`}
              {...Geometry.of(series.place(i))}
              title={t("trend.gateFailed")}
            />
          ),
      )}
      {index === null ? (
        <i className={`${DOT} size-[7px]`} {...Geometry.of(series.place(series.last))} />
      ) : (
        <>
          <i
            className="pointer-events-none absolute inset-y-0 z-1 w-0 border-l border-dashed border-line-strong"
            {...Geometry.of({ left: series.place(index).left })}
          />
          <i className={`${DOT} size-[9px]`} {...Geometry.of(series.place(index))} />
          <TrendReadout key={index} series={series} index={index} better={better} />
        </>
      )}
    </div>
  );
}
