// Measures of a report: issues, ratings, duplication, coverage, tests, Halstead and functions.
import type { Rating } from "./common.js";
import type { PluginKind, HalsteadCounts, FunctionMetrics } from "./plugin.js";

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
