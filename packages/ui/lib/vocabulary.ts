import type { GateMetric, IssueType, ProjectTag, Severity } from "@qualis/schema";

export type MetricKind = "rating" | "int" | "pct" | "debt";

/** A metric that counts something. */
export type CountMetric = {
  [M in GateMetric]: (typeof Vocabulary.METRIC_KIND)[M] extends "int" ? M : never;
}[GateMetric];

/** The parts and colours of the report vocabulary. */
export class Vocabulary {
  static readonly ISSUE_TYPES: readonly IssueType[] = ["bug", "vulnerability", "security-hotspot", "code-smell"];
  static readonly SEVERITIES: readonly Severity[] = ["blocker", "critical", "major", "minor", "info"];

  static readonly PROJECT_TAGS: readonly ProjectTag[] = ["frontend", "backend", "api", "database"];

  static readonly TYPE_COUNT_KEY = {
    bug: "bugs",
    vulnerability: "vulnerabilities",
    "security-hotspot": "securityHotspots",
    "code-smell": "codeSmells",
  } as const satisfies Record<IssueType, string>;

  /** Muted, flat colours of the stacked bars, as background classes. */
  static readonly TYPE_COLOR: Record<IssueType, string> = {
    bug: "bg-fill-bug",
    vulnerability: "bg-danger",
    "security-hotspot": "bg-(--cov-part)",
    "code-smell": "bg-fill-quiet",
  };

  static readonly SEVERITY_COLOR: Record<Severity, string> = {
    blocker: "bg-blocker",
    critical: "bg-danger",
    major: "bg-fill-major",
    minor: "bg-fill-quiet",
    info: "bg-fill-faint",
  };

  static readonly METRIC_KIND = {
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
  } as const satisfies Record<GateMetric, MetricKind>;

  static readonly LANGUAGE: Record<string, { name: string; color: string }> = {
    typescript: { name: "TypeScript", color: "bg-fill-typescript" },
    javascript: { name: "JavaScript", color: "bg-(--r-c)" },
    csharp: { name: "C#", color: "bg-dup" },
    razor: { name: "Razor", color: "bg-fill-quiet" },
    ruby: { name: "Ruby", color: "bg-fill-bug" },
    erb: { name: "ERB", color: "bg-fill-major" },
  };

  private static readonly EXTENSION_MARK: Record<string, string> = {
    ts: "TS",
    tsx: "TSX",
    mts: "TS",
    cts: "TS",
    js: "JS",
    jsx: "JSX",
    mjs: "JS",
    cjs: "JS",
    cs: "C#",
    rake: "RB",
    gemspec: "RB",
    ru: "RB",
  };

  static isCount(metric: GateMetric): metric is CountMetric {
    return Vocabulary.METRIC_KIND[metric] === "int";
  }

  /** The letters of a file's badge: `TS` for a.ts, the start of any other extension. */
  static fileMark(this: void, path: string): string {
    const ext = path.split(".").pop()?.toLowerCase() ?? "";

    return Vocabulary.EXTENSION_MARK[ext] ?? (ext.slice(0, 3).toUpperCase() || "•");
  }
}
