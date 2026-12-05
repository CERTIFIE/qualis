import type { GateMetric, IssueType, Severity } from "@qualis/schema";

// Colours and kinds of the report vocabulary; the labels are under vocab in the dictionary.

export const ISSUE_TYPES: readonly IssueType[] = ["bug", "vulnerability", "security-hotspot", "code-smell"];
export const SEVERITIES: readonly Severity[] = ["blocker", "critical", "major", "minor", "info"];

export const TYPE_COUNT_KEY = {
  bug: "bugs",
  vulnerability: "vulnerabilities",
  "security-hotspot": "securityHotspots",
  "code-smell": "codeSmells",
} as const satisfies Record<IssueType, string>;

/** Muted, flat colours of the stacked bars. */
export const TYPE_COLOR: Record<IssueType, string> = {
  bug: "#4f7bab",
  vulnerability: "#a32d2d",
  "security-hotspot": "#c49a2c",
  "code-smell": "#b9b7ad",
};

export const SEVERITY_COLOR: Record<Severity, string> = {
  blocker: "#5e1a1a",
  critical: "#a32d2d",
  major: "#c98a4b",
  minor: "#b9b7ad",
  info: "#dcdad2",
};

export type MetricKind = "rating" | "int" | "pct" | "debt";

/** How each gate metric is formatted; its label is vocab.metric.<metric> in the dictionary. */
export const METRIC_KIND: Record<GateMetric, MetricKind> = {
  reliabilityRating: "rating",
  securityRating: "rating",
  maintainabilityRating: "rating",
  issues: "int",
  blockerIssues: "int",
  criticalIssues: "int",
  majorIssues: "int",
  bugs: "int",
  vulnerabilities: "int",
  securityHotspots: "int",
  codeSmells: "int",
  technicalDebtMinutes: "debt",
  debtRatio: "pct",
  coverage: "pct",
  lineCoverage: "pct",
  branchCoverage: "pct",
  duplicatedLinesDensity: "pct",
  testFailures: "int",
  testSuccessDensity: "pct",
  failedFiles: "int",
  uncheckedDependencies: "int",
};

export const LANGUAGE: Record<string, { name: string; color: string }> = {
  typescript: { name: "TypeScript", color: "#185fa5" },
  javascript: { name: "JavaScript", color: "#d9b04a" },
  csharp: { name: "C#", color: "#7a6fb0" },
};

const EXTENSION_MARK: Record<string, string> = { ts: "TS", tsx: "TSX", mts: "TS", cts: "TS", js: "JS", jsx: "JSX", mjs: "JS", cjs: "JS", cs: "C#" };

export function fileMark(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";

  return EXTENSION_MARK[ext] ?? (ext.slice(0, 3).toUpperCase() || "•");
}
