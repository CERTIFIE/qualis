// The analysis report (report.json) and its parts.
import type { IssueType, Characteristic, Severity, TextRange, RuleScope, RuleDefinition } from "./common.js";
import type { FileMeasures, SecondaryLocation } from "./plugin.js";
import type { DependencySourceId, DependencyReport } from "./dependencies.js";
import type { PluginInfo, HalsteadMeasures, FunctionReport, OverallMeasures, NewCodeMeasures, FileCoverage } from "./measures.js";
import type { QualityGateResult } from "./gate.js";

export const REPORT_SCHEMA_VERSION = "1.0.0";

/** Version of the solution index format (`.qualis/solution.json`). */
export const SOLUTION_SCHEMA_VERSION = "1.0.0";

export interface FileReport {
  /** Path relative to the project root, with forward slashes. */
  path: string;
  language: string;
  plugin: string;
  /** True for test code (`tests.sources`). */
  test?: boolean;
  measures: FileMeasures & {
    issues: number;
    duplicatedLines: number;
    technicalDebtMinutes: number;
    halstead: HalsteadMeasures | null;
    /** Lowest maintainability index among the file's functions; null without data. */
    maintainabilityIndex: number | null;
  };
  functions: FunctionReport[];
  /** Lines added or changed since the new-code reference; absent when no reference is available. */
  newLines?: number[];
  coverage?: FileCoverage;
  /** File content, only when `output.includeSources` is enabled. */
  source?: string;
  /** SHA-256 (hex) of the analysed content (UTF-8, without byte order mark), to detect later changes. */
  sha256?: string;
}

export interface Issue {
  /** Stable fingerprint: survives line shifts as long as the offending line is unchanged. */
  id: string;
  ruleId: string;
  type: IssueType;
  characteristic: Characteristic;
  severity: Severity;
  message: string;
  path: string;
  range: TextRange;
  secondaryLocations?: SecondaryLocation[];
  effortMinutes: number;
  tags: string[];
  /** True when the issue is on new code. False when no reference is available. */
  isNew: boolean;
}

export interface ActiveRule extends RuleDefinition {
  plugin: string;
  /** Severity defined by the plugin, before configuration overrides. */
  defaultSeverity: Severity;
  /** Effective parameter values. */
  paramValues: Record<string, number | string | boolean>;
  /** Effective scope in this analysis. */
  scope?: RuleScope;
  /** Set on rules of other tools whose issues were imported (`plugin` is then `external`). */
  external?: ExternalRuleOrigin;
}

/** Where an external rule comes from. */
export interface ExternalRuleOrigin {
  /** Tool name as written in the report, e.g. `ESLint`. */
  tool: string;
  /** Rule id in the tool, e.g. `react-hooks/exhaustive-deps`. */
  ruleId: string;
  helpUri?: string;
}

export interface DuplicationOccurrence {
  path: string;
  startLine: number;
  endLine: number;
}

export interface DuplicationGroup {
  id: string;
  /** Number of duplicated tokens. */
  tokens: number;
  occurrences: DuplicationOccurrence[];
}

export type TestStatus = "passed" | "failed" | "error" | "skipped";

export interface TestCase {
  name: string;
  className?: string;
  status: TestStatus;
  durationMs: number;
  message?: string;
}

export interface TestSuite {
  name: string;
  /** Report file the suite was read from. */
  report: string;
  tests: number;
  failed: number;
  errors: number;
  skipped: number;
  durationMs: number;
  cases: TestCase[];
}

export interface Diagnostic {
  level: "error" | "warning" | "info";
  /** `core` or the id of the plugin that produced the diagnostic. */
  source: string;
  message: string;
  path?: string;
}

/** The phases of an analysis, in the order they run. */
export const PHASE_NAMES = [
  "commands",
  "vcs",
  "plugins",
  "files",
  "external issues",
  "duplication",
  "coverage",
  "tests",
  "dependencies",
  "measures",
] as const;

export type PhaseName = (typeof PHASE_NAMES)[number];

export interface AnalysisPhase {
  name: PhaseName;
  durationMs: number;
}

export interface VcsInfo {
  type: "git";
  revision: string | null;
  branch: string | null;
  /** True when the working tree has uncommitted changes. */
  dirty: boolean;
  /** Folder of the project relative to the root of the work tree, with forward slashes (`""` at the root). */
  projectPath?: string;
}

export interface NewCodeInfo {
  /** Reference as configured or detected, e.g. `origin/main`. */
  reference: string;
  /** Commit the diff was computed against (merge base). */
  baseRevision: string;
}

/** Settings the measures and ratings of an analysis depend on. */
export interface AnalysisParameters {
  ratings: { developmentCostMinutesPerLine: number; maintainabilityThresholds: [number, number, number, number] };
  duplication: { enabled: boolean; minTokens: number; minLines: number };
  coverage: { missingFiles: "uncovered" | "ignore" };
  /** Settings of the dependency check, when it ran. */
  dependencies?: { sources: DependencySourceId[]; offline: boolean; privatePackages: "skip" | "check"; skipPaths: string[]; ignored: string[] };
}

/** Why an analysis has no new code. */
export interface NewCodeStatus {
  /** `unavailable`: new code should exist but could not be determined (no git, shallow clone, missing base branch). */
  status: "disabled" | "reference-branch" | "unavailable";
  message: string;
}

/** A test runner found in the project, and the command that makes it write a report Qualis reads. */
export interface TestRunnerSuggestion {
  name: string;
  /** Run in the project folder. */
  command: string;
  /** Patterns (relative to the project folder) matching the report the command writes. */
  reports: string[];
  /** What else the command needs, e.g. a reporter package. */
  note?: string;
}

/** Why a measure has no data, and how to get it. */
export interface MissingData {
  /**
   * `not-configured`: no report pattern is set; `no-match`: no file matches the patterns; `not-trusted`: the
   * `tests.run` commands were skipped because the project is not trusted; `command-failed`: they ran but wrote
   * no report; `unmatched-files`: the reports name none of the analysed files; `no-test-code`: the project has
   * no test code (`tests.sources`) and no report.
   */
  reason: "not-configured" | "no-match" | "not-trusted" | "command-failed" | "unmatched-files" | "no-test-code";
  message: string;
  /** What to do to get the data. */
  fix?: string;
  /** The report patterns that were searched. */
  patterns?: string[];
  /** Test source files found in the project. */
  testFiles?: number;
  runner?: TestRunnerSuggestion;
}

export interface Report {
  $schema?: string;
  schemaVersion: string;
  tool: {
    name: "qualis";
    version: string;
    plugins: PluginInfo[];
  };
  project: { key: string; name: string };
  analysis: {
    id: string;
    startedAt: string;
    finishedAt: string;
    durationMs: number;
    vcs: VcsInfo | null;
    newCode: NewCodeInfo | null;
    /** Set when `newCode` is null: why. */
    newCodeStatus?: NewCodeStatus;
    /** Set for each of `measures.overall.tests` and `measures.overall.coverage` that is null: why. */
    missingData?: { tests?: MissingData; coverage?: MissingData };
    /** The settings the measures and ratings were computed with, so that a reader can reproduce them. */
    parameters?: AnalysisParameters;
    /** Time spent in each phase of the analysis, in the order they ran: where a slow analysis spends its time. */
    phases?: AnalysisPhase[];
  };
  qualityGate: QualityGateResult;
  measures: {
    overall: OverallMeasures;
    newCode: NewCodeMeasures | null;
  };
  files: FileReport[];
  issues: Issue[];
  rules: ActiveRule[];
  duplications: DuplicationGroup[];
  tests: { reports: string[]; suites: TestSuite[] } | null;
  coverageReports: string[];
  /** External issue reports that were imported. */
  externalIssueReports?: string[];
  /** Known vulnerabilities of the dependencies (absent when the check is disabled). */
  dependencies?: DependencyReport;
  diagnostics: Diagnostic[];
}
