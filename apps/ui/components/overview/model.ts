// Shared types and helpers of the project overview cards.
import type { GateMetric, MissingData, OverallMeasures, NewCodeMeasures, QualityGateConditionResult, Report } from "@qualis/schema";
import { fDebt, fInt, fPct } from "@/lib/format";
import type { ScopedTranslator } from "@/i18n/translator";
import { METRIC_KIND, type MetricKind } from "@/lib/vocab";

/** The overview part of the dictionary. */
export type OverviewT = ScopedTranslator<"overview">;

export interface OverviewLinks {
  /** Same page with other search params. */
  self: (patch: Record<string, string | null>) => string;
  issues?: (query: string) => string;
  file?: (path: string, line?: number) => string;
  code?: string;
}

/** Props shared by the overview cards: the report, the scope shown (new or overall code) and the links. */
export interface OverviewCardProps {
  report: Report;
  isNew: boolean;
  links: OverviewLinks;
}

/** The hotspot tabs; their labels are overview.hotspots.tabs.<tab>. */
export const HOTSPOT_TABS = ["complexity", "cognitiveComplexity", "maintainabilityIndex"] as const;

export type HotspotTab = (typeof HOTSPOT_TABS)[number];

/** The history tabs; their labels are overview.history.tabs.<tab>. */
export const HISTORY_TABS = ["issues", "coverage", "debt", "loc"] as const;

export type HistoryMetric = (typeof HISTORY_TABS)[number];

/** The measures of the scope shown: new code when there is some and it is selected, overall code otherwise. */
export function scopeMeasures(report: Report, isNew: boolean): OverallMeasures | NewCodeMeasures {
  const nc = report.measures.newCode;

  return isNew && nc ? nc : report.measures.overall;
}

/** Search query that keeps the new-code scope in the links to the issues. */
export const newQuery = (isNew: boolean) => (isNew ? "&new=1" : "");

export function fmtMetric(v: number | string | null, kind: MetricKind): string {
  if (v === null) {
    return "—";
  }

  if (typeof v === "string") {
    return v;
  }

  if (kind === "pct") {
    return fPct(v);
  }

  if (kind === "debt") {
    return fDebt(v);
  }

  return fInt(v);
}

export function thresholdText(c: QualityGateConditionResult, t: OverviewT): string {
  const kind = METRIC_KIND[c.metric as GateMetric];

  if (kind === "rating") {
    return t("gate.worseThan", { threshold: String(c.threshold) });
  }

  const threshold = fmtMetric(c.threshold, kind);

  return c.operator === "gt" ? t("gate.failsAbove", { threshold }) : t("gate.failsBelow", { threshold });
}

export function noDataReason(c: QualityGateConditionResult, t: OverviewT): string {
  if (c.reason) {
    return c.onNoData === "warn" ? t("gate.notEvaluated", { reason: c.reason }) : c.reason;
  }

  if (c.scope === "new") {
    return t("gate.noNewCode");
  }

  if (c.metric.startsWith("test")) {
    return t("gate.noTestReports");
  }

  if (["coverage", "lineCoverage", "branchCoverage"].includes(c.metric)) {
    return t("gate.noCoverageReport");
  }

  return t("gate.noData");
}

export function missingTitle(kind: "tests" | "coverage", data: MissingData | undefined, t: OverviewT): string {
  if (data) {
    return t(`missing.${data.reason}.${kind}`);
  }

  return kind === "tests" ? t("missing.noTestReports") : t("missing.noCoverageReport");
}
