// The values of the contract that code needs at run time; test/constants.test.ts checks them against the schemas.
import type { Characteristic, GateMetric, IssueType, PhaseName, ProjectTag, Rating, Severity } from "./types/index.js";

export const ISSUE_TYPES: readonly IssueType[] = ["bug", "vulnerability", "security-hotspot", "code-smell"];

export const SEVERITIES: readonly Severity[] = ["blocker", "critical", "major", "minor", "info"];

export const RATINGS: readonly Rating[] = ["A", "B", "C", "D", "E"];

/** What a project can be made of, in the order they are shown. */
export const PROJECT_TAGS: readonly ProjectTag[] = ["frontend", "backend", "api", "database"];

export const CHARACTERISTIC_BY_TYPE: Readonly<Record<IssueType, Characteristic>> = {
  bug: "reliability",
  vulnerability: "security",
  "security-hotspot": "security",
  "code-smell": "maintainability",
};

export const REPORT_SCHEMA_VERSION = "1.2.0";

/** Version of the solution index format (`.qualis/solution.json`). */
export const SOLUTION_SCHEMA_VERSION = "1.1.0";

/** The phases of an analysis, in the order they run. */
export const PHASE_NAMES: readonly PhaseName[] = [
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
];

export const GATE_METRICS: readonly GateMetric[] = [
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
];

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
