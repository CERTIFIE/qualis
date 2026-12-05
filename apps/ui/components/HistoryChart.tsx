"use client";

import { useLocale, useTranslations } from "next-intl";
import { TrendChart, type TrendFormat as ChartFormat } from "./TrendChart";
import { fDate, fDebt, fInt, fPct } from "@/lib/format";

export interface HistoryPoint {
  id: string;
  finishedAt: string;
  issues: number;
  coverage: number | null;
  debt: number;
  loc: number;
  gate: "passed" | "failed";
}

type Metric = "issues" | "coverage" | "debt" | "loc";

/** How each metric is drawn; its label is overview.history.tabs.<metric> in the dictionary. */
const META: Record<Metric, { format: ChartFormat; better: "lower" | "higher" | null; fmt: (v: number) => string }> = {
  issues: { format: "int", better: "lower", fmt: fInt },
  coverage: { format: "pct", better: "higher", fmt: (v) => fPct(v) },
  debt: { format: "debt", better: "lower", fmt: fDebt },
  loc: { format: "int", better: null, fmt: fInt },
};

/** The Activity chart: the soft area trend of the chosen metric, failed quality gates marked, with a legend and a table view. */
export function HistoryChart({ points, metric }: { points: HistoryPoint[]; metric: Metric }) {
  const t = useTranslations("overview.history");
  const locale = useLocale();
  const m = META[metric];
  const value = (p: HistoryPoint) => (metric === "coverage" ? p.coverage : p[metric]) ?? 0;

  return (
    <div>
      <TrendChart big label={t(`tabs.${metric}`)} format={m.format} better={m.better} points={points.map((p) => ({ date: p.finishedAt, value: value(p), failed: p.gate === "failed" }))} />
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-faint">
        <span className="inline-flex items-center gap-1.5">
          <i className="lg-dot" />
          {t("thisAnalysis")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="lg-dot fail" />
          {t("gateFailed")}
        </span>
      </div>
      <details className="astable">
        <summary>{t("asTable")}</summary>
        <table className="tabular">
          <tbody>
            {points.map((p) => (
              <tr key={p.id}>
                <td>{fDate(p.finishedAt, locale)}</td>
                <td style={{ color: "var(--fg)" }}>{m.fmt(value(p))}</td>
                <td>{p.gate === "failed" ? t("rowFailed") : t("rowPassed")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
