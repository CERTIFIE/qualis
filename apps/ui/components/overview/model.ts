// Shared types and helpers of the project overview cards.
import type { GateMetric, MissingData, OverallMeasures, NewCodeMeasures, QualityGateConditionResult, Report } from "@qualis/schema";
import { fDebt, fInt, fPct } from "@/lib/format";
import { METRIC, type MetricKind } from "@/lib/vocab";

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

export const HOTSPOT_TABS = { complexity: "Cyclomatic", cognitiveComplexity: "Cognitive", maintainabilityIndex: "Lowest MI" } as const;

export type HotspotTab = keyof typeof HOTSPOT_TABS;

export const HISTORY_TABS = { issues: "Issues", coverage: "Coverage", debt: "Technical debt", loc: "Lines of code" } as const;

export type HistoryMetric = keyof typeof HISTORY_TABS;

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

export function thresholdText(c: QualityGateConditionResult): string {
  const kind = METRIC[c.metric as GateMetric].kind;

  if (kind === "rating") {
    return `worse than ${c.threshold}`;
  }

  return c.operator === "gt" ? `fails above ${fmtMetric(c.threshold, kind)}` : `fails below ${fmtMetric(c.threshold, kind)}`;
}

export function noDataReason(c: QualityGateConditionResult): string {
  if (c.reason) {
    return c.onNoData === "warn" ? `not evaluated: ${c.reason}` : c.reason;
  }

  if (c.scope === "new") {
    return "no new code in this analysis";
  }

  if (c.metric.startsWith("test")) {
    return "no test reports";
  }

  if (["coverage", "lineCoverage", "branchCoverage"].includes(c.metric)) {
    return "no coverage report";
  }

  return "no data";
}

const MISSING_TITLE: Record<MissingData["reason"], { tests: string; coverage: string }> = {
  "not-configured": { tests: "No test report configured", coverage: "No coverage report configured" },
  "no-match": { tests: "No test report found", coverage: "No coverage report found" },
  "not-trusted": { tests: "Tests not run: the project is not trusted", coverage: "Tests not run: the project is not trusted" },
  "command-failed": { tests: "tests.run wrote no test report", coverage: "tests.run wrote no coverage report" },
  "unmatched-files": { tests: "The test reports name no analysed file", coverage: "The coverage reports name no analysed file" },
  "no-test-code": { tests: "No tests in this project", coverage: "No tests in this project" },
};

export function missingTitle(kind: "tests" | "coverage", data: MissingData | undefined): string {
  if (data) {
    return MISSING_TITLE[data.reason][kind];
  }

  return kind === "tests" ? "No test reports in this analysis" : "No coverage report";
}
