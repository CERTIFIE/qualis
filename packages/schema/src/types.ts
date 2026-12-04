/**
 * Qualis public data contracts.
 *
 * These TypeScript types mirror the JSON Schemas shipped in `schemas/`. The JSON
 * Schemas are normative: tools written in other languages should rely on them.
 */

// ---------------------------------------------------------------------------
// Shared vocabulary
// ---------------------------------------------------------------------------

/**
 * Kind of finding. Each type feeds exactly one quality characteristic.
 * A security hotspot is security-sensitive code that needs a manual review: it
 * is reported and counted, but it does not lower the security rating.
 */
export type IssueType = "bug" | "vulnerability" | "security-hotspot" | "code-smell";

/** Quality characteristics (ISO/IEC 25010 terminology). */
export type Characteristic = "reliability" | "security" | "maintainability";

export type Severity = "blocker" | "critical" | "major" | "minor" | "info";

export type Rating = "A" | "B" | "C" | "D" | "E";

export const ISSUE_TYPES: readonly IssueType[] = ["bug", "vulnerability", "security-hotspot", "code-smell"];
export const SEVERITIES: readonly Severity[] = ["blocker", "critical", "major", "minor", "info"];
export const RATINGS: readonly Rating[] = ["A", "B", "C", "D", "E"];

export const CHARACTERISTIC_BY_TYPE: Readonly<Record<IssueType, Characteristic>> = {
  bug: "reliability",
  vulnerability: "security",
  "security-hotspot": "security",
  "code-smell": "maintainability",
};

/**
 * A range of text inside a file. Lines and columns are 1-based; columns are
 * counted in UTF-16 code units and `endColumn` is exclusive (same convention as
 * SARIF 2.1.0).
 */
export interface TextRange {
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
}

/** An authoritative source a rule is derived from. */
export interface Reference {
  /** Publisher, e.g. "MITRE CWE", "OWASP", "MDN Web Docs", "Microsoft Learn", "NIST". */
  publisher: string;
  /** Short identifier when the source has one, e.g. "CWE-95" or "CA5351". */
  id?: string;
  title: string;
  url: string;
}

export interface RuleParameter {
  name: string;
  description: string;
  type: "integer" | "number" | "string" | "boolean";
  default: number | string | boolean;
}

/** Code a rule applies to: production code, test code, or both. */
export type RuleScope = "main" | "test" | "all";

/** Static description of a rule, published by a language plugin. */
export interface RuleDefinition {
  /** Globally unique id in the form `<pluginId>:<key>`, e.g. `typescript:no-eval`. */
  id: string;
  /** Short human readable title. */
  name: string;
  /** Language ids this rule applies to. */
  languages: string[];
  type: IssueType;
  /** Default severity. */
  severity: Severity;
  tags: string[];
  /** Whether the rule runs when the configuration does not mention it. */
  enabledByDefault: boolean;
  /** Estimated remediation effort of one issue, in minutes. */
  effortMinutes: number;
  /** What the rule detects. Plain text; `inline code` in backticks; paragraphs separated by blank lines. */
  description: string;
  /** Why it matters, summarising the referenced sources in the plugin author's own words. */
  rationale: string;
  /** Known limitations and accepted exceptions. */
  exceptions?: string;
  noncompliantExample?: string;
  compliantExample?: string;
  params?: RuleParameter[];
  /** Authoritative sources. At least one is required. */
  references: Reference[];
  /**
   * Ids of rules of other plugins that this rule replaces. While this rule is
   * enabled and its plugin prepared successfully, the superseded rules do not run
   * (unless the configuration enables them explicitly).
   */
  supersedes?: string[];
  /** Default code the rule applies to. When absent: `all` for bugs, `main` for the other types. */
  scope?: RuleScope;
}

export interface LanguageDescriptor {
  /** Stable language id, e.g. `typescript`, `javascript`, `csharp`. */
  id: string;
  name: string;
  /** Lower-case file extensions including the dot, e.g. `.ts`. */
  extensions: string[];
}

/**
 * `language`: owns the files with its extensions and returns issues and measures.
 * `rule-pack`: adds rules (issues only) to files of languages owned by language plugins.
 */
export type PluginKind = "language" | "rule-pack";

/** Identity and capabilities of a plugin. */
export interface PluginManifest {
  /** Plugin API version implemented by the plugin. */
  apiVersion: 1;
  /** Defaults to `language`. */
  kind?: PluginKind;
  /** Stable plugin id, lower-case, used as rule id prefix. */
  id: string;
  name: string;
  version: string;
  description?: string;
  homepage?: string;
  languages: LanguageDescriptor[];
  rules: RuleDefinition[];
}

// ---------------------------------------------------------------------------
// Plugin results (per file)
// ---------------------------------------------------------------------------

/** Size and complexity measures of a single file, computed by its plugin. */
export interface FileMeasures {
  /** Physical lines. A trailing line break does not start a new line. */
  lines: number;
  /** Non-comment lines of code: lines containing at least one token that is not a comment. */
  ncloc: number;
  /** Lines containing comment text. */
  commentLines: number;
  functions: number;
  classes: number;
  statements: number;
  /** McCabe cyclomatic complexity (sum over the file). */
  complexity: number;
  /** Cognitive complexity (sum over the file). */
  cognitiveComplexity: number;
}

export interface SecondaryLocation {
  range: TextRange;
  message?: string;
}

/** An issue as reported by a plugin, before the core enriches it. */
export interface PluginIssue {
  ruleId: string;
  message: string;
  range: TextRange;
  secondaryLocations?: SecondaryLocation[];
  /** Overrides the rule's `effortMinutes` for this issue. */
  effortMinutes?: number;
}

/** A token used for duplication detection. */
export interface CpdToken {
  /** Normalised token text. Two tokens are equal when their images are equal. */
  image: string;
  startLine: number;
  endLine: number;
}

export interface PluginDiagnostic {
  level: "error" | "warning" | "info";
  message: string;
}

/** Raw Halstead counts (M. H. Halstead, Elements of Software Science, 1977). */
export interface HalsteadCounts {
  /** n1: number of distinct operators. */
  distinctOperators: number;
  /** n2: number of distinct operands. */
  distinctOperands: number;
  /** N1: total occurrences of operators. */
  totalOperators: number;
  /** N2: total occurrences of operands. */
  totalOperands: number;
}

/** Measures of one function-like element (function, method, constructor, accessor, lambda). */
export interface FunctionMetrics {
  /** Display name, e.g. `UserService.save` or `<anonymous>`. */
  name: string;
  kind: "function" | "method" | "constructor" | "accessor" | "lambda" | "local-function";
  range: TextRange;
  ncloc: number;
  parameters: number;
  complexity: number;
  cognitiveComplexity: number;
  /** Deepest nesting of control structures inside the body (0 = flat). */
  maxNestingDepth: number;
  halstead?: HalsteadCounts;
}

/** Result of a rule pack for one file. */
export interface RulePackAnalysis {
  issues: PluginIssue[];
  diagnostics?: PluginDiagnostic[];
}

export interface FileAnalysis {
  issues: PluginIssue[];
  measures: FileMeasures;
  /** Per-function measures. Optional, but required for function statistics and the maintainability index. */
  functions?: FunctionMetrics[];
  /** Halstead counts of the whole file. */
  halstead?: HalsteadCounts;
  /** Line numbers (1-based) that contain code. Used for new-code measures. */
  codeLines?: number[];
  /**
   * Lines a coverage tool would count as executable (statements, initializers).
   * Used as the lines to cover of files missing from the coverage reports; `codeLines` otherwise.
   */
  executableLines?: number[];
  /** Token stream for duplication detection, in source order. Omit to skip the file. */
  cpdTokens?: CpdToken[];
  diagnostics?: PluginDiagnostic[];
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

export const REPORT_SCHEMA_VERSION = "1.0.0";
/** Version of the solution index format (`.qualis/solution.json`). */
export const SOLUTION_SCHEMA_VERSION = "1.0.0";

export interface PluginInfo {
  id: string;
  name: string;
  version: string;
  apiVersion: number;
  /** `module` for in-process JavaScript plugins, `process` for stdio plugins. */
  transport: "module" | "process";
  kind: PluginKind;
  languages: string[];
}

export interface IssueCounts {
  total: number;
  blocker: number;
  critical: number;
  major: number;
  minor: number;
  info: number;
  bugs: number;
  vulnerabilities: number;
  securityHotspots: number;
  codeSmells: number;
}

export interface Ratings {
  reliability: Rating;
  security: Rating;
  maintainability: Rating;
}

export interface DuplicationMeasures {
  duplicatedLines: number;
  duplicatedBlocks: number;
  duplicatedFiles: number;
  /** Percentage of duplicated lines over all lines, 0-100. */
  duplicatedLinesDensity: number;
}

export interface CoverageMeasures {
  linesToCover: number;
  coveredLines: number;
  uncoveredLines: number;
  conditionsToCover: number;
  coveredConditions: number;
  uncoveredConditions: number;
  /** Percentage 0-100, null when there is nothing to cover. */
  lineCoverage: number | null;
  /** Percentage 0-100, null when no branch data is available. */
  branchCoverage: number | null;
  /** Combined line + condition coverage, percentage 0-100. */
  coverage: number | null;
}

export interface TestMeasures {
  total: number;
  passed: number;
  failed: number;
  errors: number;
  skipped: number;
  durationMs: number;
  /** Passed tests over executed tests, percentage 0-100. */
  successDensity: number | null;
}

/** Derived Halstead measures. */
export interface HalsteadMeasures extends HalsteadCounts {
  /** n = n1 + n2 */
  vocabulary: number;
  /** N = N1 + N2 */
  length: number;
  /** V = N × log2(n) */
  volume: number;
  /** D = (n1 / 2) × (N2 / n2) */
  difficulty: number;
  /** E = D × V */
  effort: number;
  /** T = E / 18 seconds */
  timeSeconds: number;
  /** B = E^(2/3) / 3000 */
  deliveredBugs: number;
}

export interface FunctionReport extends Omit<FunctionMetrics, "halstead"> {
  halstead: HalsteadMeasures | null;
  /**
   * Maintainability index 0-100 (Microsoft Visual Studio variant):
   * max(0, (171 − 5.2 ln V − 0.23 CC − 16.2 ln LOC) × 100 / 171). Null without Halstead data.
   */
  maintainabilityIndex: number | null;
}

/** Number of functions per cyclomatic complexity band. */
export interface ComplexityDistribution {
  /** 1-10 */
  low: number;
  /** 11-20 */
  moderate: number;
  /** 21-50 */
  high: number;
  /** above 50 */
  veryHigh: number;
}

/** Number of functions per maintainability index band (Microsoft Visual Studio bands). */
export interface MaintainabilityDistribution {
  /** 20-100 */
  high: number;
  /** 10-19 */
  moderate: number;
  /** 0-9 */
  low: number;
}

export interface FunctionStatistics {
  count: number;
  averageComplexity: number;
  maxComplexity: number;
  averageCognitiveComplexity: number;
  maxCognitiveComplexity: number;
  averageNcloc: number;
  averageParameters: number;
  maxNestingDepth: number;
  complexityDistribution: ComplexityDistribution;
  /** Null when no plugin provides Halstead data. */
  averageMaintainabilityIndex: number | null;
  minMaintainabilityIndex: number | null;
  maintainabilityDistribution: MaintainabilityDistribution | null;
}

export interface FunctionRef {
  path: string;
  name: string;
  startLine: number;
  value: number;
}

export interface OverallMeasures {
  files: number;
  lines: number;
  ncloc: number;
  commentLines: number;
  /** commentLines / (ncloc + commentLines), percentage 0-100. */
  commentLinesDensity: number;
  functions: number;
  classes: number;
  statements: number;
  complexity: number;
  cognitiveComplexity: number;
  /** Cyclomatic complexity per 1000 lines of code. */
  complexityDensity: number;
  functionStats: FunctionStatistics;
  /** Sum of the file-level Halstead volume, effort and delivered-bug estimates. Null without Halstead data. */
  halstead: { volume: number; effort: number; deliveredBugs: number } | null;
  /** The functions with the highest values, for quick human triage (max 10 each). */
  hotspots: {
    complexity: FunctionRef[];
    cognitiveComplexity: FunctionRef[];
    /** Lowest maintainability index first. */
    maintainabilityIndex: FunctionRef[];
  };
  issues: IssueCounts;
  ratings: Ratings;
  technicalDebtMinutes: number;
  /** Remediation cost over development cost, percentage 0-100+. */
  debtRatio: number;
  duplication: DuplicationMeasures;
  coverage: CoverageMeasures | null;
  tests: TestMeasures | null;
  /** Size of the test code (`tests.sources`), which the other measures leave out. */
  testCode?: { files: number; lines: number; ncloc: number };
  /** Files a plugin claimed but could not analyse: missing from every other measure (each is an error diagnostic). */
  failedFiles?: number;
  /** Package versions no advisory source could check; null when the dependency check is disabled. */
  uncheckedDependencies?: number | null;
}

export interface NewCodeMeasures {
  /** Lines added or changed since the reference. */
  lines: number;
  /** Added or changed lines that contain code. */
  ncloc: number;
  issues: IssueCounts;
  ratings: Ratings;
  technicalDebtMinutes: number;
  debtRatio: number;
  duplicatedLines: number;
  duplicatedLinesDensity: number;
  coverage: CoverageMeasures | null;
}

export interface FileCoverage {
  /**
   * True when no coverage report mentions the file and it is counted as not
   * covered (`coverage.missingFiles: "uncovered"`); its lines of code are the lines to cover.
   */
  notInReports?: boolean;
  coveredLines: number[];
  uncoveredLines: number[];
  /** Lines with branches where not every condition was covered. */
  partialLines: { line: number; covered: number; total: number }[];
}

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

export type MetricScope = "overall" | "new";
export type GateOperator = "gt" | "lt";

export interface QualityGateConditionResult {
  metric: GateMetric;
  scope: MetricScope;
  operator: GateOperator;
  threshold: number | Rating;
  actual: number | Rating | null;
  status: "passed" | "failed" | "no-data";
  /**
   * Set when the condition had no data: the policy that applied (`fail` turns the status into `failed`).
   * Conditions that do not apply to the analysis (new code on the reference branch, or disabled) get `ignore`.
   */
  onNoData?: NoDataPolicy;
  /** Set when the condition had no data: why, in words. */
  reason?: string;
}

/** What a quality gate condition without data does. */
export type NoDataPolicy = "ignore" | "warn" | "fail";

export interface QualityGateResult {
  name: string;
  status: "passed" | "failed";
  conditions: QualityGateConditionResult[];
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

// ---------------------------------------------------------------------------
// Dependencies
// ---------------------------------------------------------------------------

export type DependencySourceId = "osv" | "github" | "nvd";
export type VulnerabilitySeverity = "critical" | "high" | "medium" | "low" | "unknown";

/** How an advisory database answered. Anything but `ok` and `disabled` is also a warning diagnostic. */
export interface DependencySourceStatus {
  id: DependencySourceId;
  name: string;
  /**
   * `ok`: every package (for NVD: every CVE) was checked; `partial`: some were not; `failed`: none was;
   * `disabled`: not consulted because of the configuration.
   */
  status: "ok" | "partial" | "failed" | "disabled";
  /** Packages (for NVD: CVEs) checked, from the network or from the cache. */
  checked: number;
  total: number;
  /** Answers taken from the local cache. */
  fromCache: number;
  /** Oldest cached answer used past its lifetime because the source could not be reached (ISO date). */
  staleSince?: string;
  /** True when a token or API key was used. */
  authenticated?: boolean;
  message?: string;
}

export interface DependencyManifest {
  /** Relative to the project root, forward slashes. */
  path: string;
  ecosystem: "npm" | "NuGet";
  /** e.g. `npm lockfile`, `NuGet lockfile`, `.NET project file`. */
  kind: string;
  packages: number;
}

/** A known vulnerability of a package version, merged across the sources by its aliases. */
export interface DependencyVulnerability {
  /** Preferred id: the CVE when there is one, otherwise the GHSA or OSV id. */
  id: string;
  /** Every id of the vulnerability in the sources (CVE, GHSA, OSV ids), `id` included. */
  aliases: string[];
  ecosystem: "npm" | "NuGet";
  package: string;
  version: string;
  /** Where the version is declared. */
  locations: { path: string; line: number }[];
  /** True for a dependency the project declares itself, false for a transitive one; absent when unknown. */
  direct?: boolean;
  dev?: boolean;
  severity: VulnerabilitySeverity;
  cvss?: { version: string; score?: number; vector?: string; source: DependencySourceId };
  summary: string;
  /** Affected versions, as the source writes them. */
  affectedVersions?: string;
  /** First version that fixes it; null when no fixed version exists; absent when unknown. */
  fixedVersion?: string | null;
  /** Sources that report it (NVD: that confirm the CVE). */
  sources: DependencySourceId[];
  /** NVD status of the CVE (e.g. `Analyzed`, `Rejected`), when NVD was asked. */
  nvdStatus?: string;
  cwes?: string[];
  published?: string;
  /** Malicious package rather than a vulnerability. */
  malicious?: boolean;
  references: string[];
  /** Accepted in the configuration (`dependencies.ignore`): listed, but no issue. */
  ignored?: { reason: string; until?: string };
}

export interface DependencyReport {
  manifests: DependencyManifest[];
  /** Distinct package versions found. */
  packages: number;
  sources: DependencySourceStatus[];
  vulnerabilities: DependencyVulnerability[];
}

// ---------------------------------------------------------------------------
// Configuration (qualis.config.json)
// ---------------------------------------------------------------------------

export const GATE_METRICS = [
  "reliabilityRating",
  "securityRating",
  "maintainabilityRating",
  "issues",
  "blockerIssues",
  "criticalIssues",
  "majorIssues",
  "bugs",
  "vulnerabilities",
  "securityHotspots",
  "codeSmells",
  "technicalDebtMinutes",
  "debtRatio",
  "coverage",
  "lineCoverage",
  "branchCoverage",
  "duplicatedLinesDensity",
  "testFailures",
  "testSuccessDensity",
  "failedFiles",
  "uncheckedDependencies",
] as const;

export type GateMetric = (typeof GATE_METRICS)[number];

/** Metrics that also exist on new code. */
export const NEW_CODE_GATE_METRICS: readonly GateMetric[] = [
  "reliabilityRating",
  "securityRating",
  "maintainabilityRating",
  "issues",
  "blockerIssues",
  "criticalIssues",
  "majorIssues",
  "bugs",
  "vulnerabilities",
  "securityHotspots",
  "codeSmells",
  "technicalDebtMinutes",
  "debtRatio",
  "coverage",
  "lineCoverage",
  "branchCoverage",
  "duplicatedLinesDensity",
];

export interface GateCondition {
  metric: GateMetric;
  /** Defaults to `overall`. */
  scope?: MetricScope;
  /** `gt`: fails when the value is greater (worse rating) than the threshold. `lt`: fails when lower. */
  operator: GateOperator;
  threshold: number | Rating;
  /** What the condition does without data (default: `qualityGate.onNoData`, itself `warn` by default). */
  onNoData?: NoDataPolicy;
}

export type ModulePluginReference = string | { module: string; options?: Record<string, unknown> };

export interface ProcessPluginReference {
  command: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
  options?: Record<string, unknown>;
}

export type PluginReference = ModulePluginReference | ProcessPluginReference;

export type RuleSetting =
  | "off"
  | "on"
  | Severity
  | {
      enabled?: boolean;
      severity?: Severity;
      params?: Record<string, number | string | boolean>;
      /** Glob patterns of files where the rule does not apply (e.g. test fixtures). */
      exclude?: string[];
      /** Code the rule applies to; overrides the rule's default. */
      scope?: RuleScope;
    };

export interface QualisConfig {
  $schema?: string;
  project?: { key?: string; name?: string };
  /** `false` in a solution member's file: ignore the settings of the solution's root configuration. */
  extends?: false;
  /** Root folder only: how a folder that contains several projects is analysed. */
  layout?: "project" | "solution";
  /** Root folder only: analyse the folder as a solution, one report per project (implies `layout: "solution"`). */
  solution?: {
    /** Default: the folder name. */
    name?: string;
    /** Member folders relative to this file; globs allowed, a leading `!` excludes. Default: the detected projects. */
    projects?: string[];
  };
  /** Glob patterns of files to analyse, relative to the project root. */
  include?: string[];
  /** Glob patterns of files to skip. */
  exclude?: string[];
  /** Skip files ignored by git (default true). */
  respectGitignore?: boolean;
  /** Language plugins. Defaults to the bundled TypeScript/JavaScript and C# plugins. */
  plugins?: PluginReference[];
  rules?: Record<string, RuleSetting>;
  coverage?: {
    reports?: string[];
    /**
     * Source files that no report mentions: `uncovered` (default) counts their lines
     * of code as not covered, for every language present in the reports; `ignore` leaves them out.
     */
    missingFiles?: "uncovered" | "ignore";
    /** Files not expected to be covered, in addition to the test code. Replaces the default list. */
    exclude?: string[];
  };
  tests?: {
    /**
     * Command lines run in the system shell from the project root before the analysis,
     * one after the other (e.g. `dotnet test`, `npm test`); a failing command is a warning.
     */
    run?: string | string[];
    /** JUnit XML or TRX reports. */
    reports?: string[];
    /** Glob patterns of test code. Replaces the default list. */
    sources?: string[];
  };
  /** Issues of other linters and analyzers, imported from their reports. */
  externalIssues?: {
    /** SARIF 2.1.0 or ESLint JSON reports. */
    reports?: string[];
    /** Issue type per external rule id (`external:<tool>:<rule>`, `*` matches any text). */
    types?: Record<string, IssueType>;
    /** Remediation effort of one issue, in minutes (default 5). */
    effortMinutes?: number;
    /** Import the build error log (SARIF) of each .NET project for its own files (default true). */
    dotnetErrorLogs?: boolean;
  };
  duplication?: { enabled?: boolean; minTokens?: number; minLines?: number; exclude?: string[] };
  /** Known vulnerabilities of the dependencies, from the lockfiles and project files. */
  dependencies?: {
    /** Default true. */
    enabled?: boolean;
    /** Advisory databases to consult (default all: `osv`, `github`, `nvd`). */
    sources?: DependencySourceId[];
    /** Use only the cache, make no network request (default false). */
    offline?: boolean;
    /** Cache folder (default: the user's cache folder, `qualis/advisories`); null disables the cache. */
    cacheDir?: string | null;
    /** Hours a cached answer is used without asking again (default 24). */
    cacheHours?: number;
    /** Time limit of each source, in seconds (default 120). */
    timeoutSeconds?: number;
    /** Package names (globs, e.g. `@acme/*`) never sent to the sources: private packages. */
    exclude?: string[];
    /** Accepted vulnerabilities: listed in the report without an issue. */
    ignore?: { id: string; reason: string; package?: string; until?: string }[];
    /** Packages from a private registry (lockfile `resolved` URL, `.npmrc`, `.yarnrc.yml`): `skip` (default) or `check`. */
    privatePackages?: "skip" | "check";
    /** Folders whose manifests are not checked (default: test, fixture, example, sample and docs folders); `[]` checks all. */
    skipPaths?: string[];
  };
  /** `auto` (default), a git ref, or null to disable new-code detection. */
  newCode?: { reference?: string | null };
  qualityGate?: {
    name?: string;
    conditions?: GateCondition[];
    /** Default for the conditions without data: `ignore`, `warn` (default) or `fail`. */
    onNoData?: NoDataPolicy;
  };
  ratings?: {
    /** Development cost of one line of code, in minutes (default 30). */
    developmentCostMinutesPerLine?: number;
    /** Upper debt-ratio bounds (percent) for ratings A, B, C, D (default [5, 10, 20, 50]). */
    maintainabilityThresholds?: [number, number, number, number];
  };
  output?: {
    dir?: string;
    formats?: ("json" | "sarif")[];
    includeSources?: boolean;
    /** Analyses kept in `<dir>/history`, the latest included (default 20; 0 disables the history). */
    history?: number;
  };
}

/** `.qualis/solution.json`: written in the root folder of a solution analysis; declares membership only. */
export interface SolutionIndex {
  $schema?: string;
  schemaVersion: string;
  name: string;
  /** When the solution was last analysed from its root. */
  analyzedAt?: string;
  members: Array<{
    /** Relative to the solution root, forward slashes. */
    path: string;
    key: string;
    name: string;
    /** The member's latest report, relative to the solution root. */
    report?: string;
  }>;
}
