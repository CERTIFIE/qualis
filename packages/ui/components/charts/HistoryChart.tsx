import { ChartNumbers } from "@/lib/chart-numbers";
import { HistoryMetrics, type HistoryMetric } from "@/lib/history-metrics";
import type { HistoryPoint } from "@/types/history-point";
import { TrendChart } from "./TrendChart";
import { useI18n } from "#i18n";

/** The Activity chart: the soft area trend of the chosen metric, failed quality gates marked, with a legend and a table view. */
export function HistoryChart({ points, metric }: { points: readonly HistoryPoint[]; metric: HistoryMetric }) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const { kind, better } = HistoryMetrics.ALL[metric];
  const trend = points.map((p) => ({
    date: p.finishedAt,
    value: HistoryMetrics.value(metric, p),
    failed: p.gate === "failed",
  }));

  return (
    <div>
      <TrendChart big label={t(`history.${metric}`)} format={kind} better={better} points={trend} />
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-faint">
        <span className="inline-flex items-center gap-1.5">
          <i className="inline-block size-2 rounded-full bg-accent" />
          {t("history.thisAnalysis")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="inline-block size-2 rounded-full border-[1.5px] border-danger bg-bg" />
          {t("trend.gateFailed")}
        </span>
      </div>
      <details className="mt-2.5 text-[12px] text-faint">
        <summary className="cursor-pointer list-none font-mono text-[10.5px] tracking-label uppercase [&::-webkit-details-marker]:hidden">
          {t("history.table")}
        </summary>
        <table className="mt-1.5 border-collapse tabular-nums [&_td]:border-b [&_td]:border-line [&_td]:py-[3px] [&_td]:pr-3.5">
          <tbody>
            {points.map((p) => (
              <tr key={p.id}>
                <td>{format.date(p.finishedAt)}</td>
                <td className="text-fg">{new ChartNumbers(i18n).write(kind, HistoryMetrics.value(metric, p))}</td>
                <td>{t(p.gate === "failed" ? "history.gateFailed" : "history.gatePassed")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
