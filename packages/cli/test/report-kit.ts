import type { QualityGateConditionResult, Report } from "@qualis/schema";

// A small valid-looking report, for the tests of what the terminal shows; each test changes what it is about.

const COUNTS = {
  total: 0,
  blocker: 0,
  critical: 0,
  major: 0,
  minor: 0,
  info: 0,
  bugs: 0,
  vulnerabilities: 0,
  codeSmells: 0,
  securityHotspots: 0,
};

export function report(): Report {
  return {
    schemaVersion: "1.0.0",
    tool: { name: "qualis", version: "0.0.0", plugins: [] },
    project: { key: "shop", name: "Shop" },
    analysis: {
      id: "1",
      startedAt: "2026-01-01T00:00:00.000Z",
      finishedAt: "2026-01-01T00:00:01.000Z",
      durationMs: 1000,
      vcs: null,
      newCode: null,
    },
    qualityGate: { name: "Gate", status: "passed", conditions: [] },
    measures: {
      overall: {
        files: 2,
        lines: 100,
        ncloc: 80,
        commentLines: 5,
        commentLinesDensity: 5,
        functions: 4,
        classes: 1,
        statements: 40,
        complexity: 12,
        cognitiveComplexity: 9,
        issues: { ...COUNTS },
        ratings: { reliability: "A", security: "A", maintainability: "A" },
        technicalDebtMinutes: 0,
        debtRatio: 0,
        duplication: { duplicatedLines: 0, duplicatedLinesDensity: 0, duplicatedBlocks: 0, duplicatedFiles: 0 },
        coverage: null,
        tests: null,
        complexityDensity: 0.1,
        hotspots: { complexity: [], cognitiveComplexity: [], maintainabilityIndex: [] },
        halstead: null,
        functionStats: {
          count: 4,
          averageComplexity: 3,
          maxComplexity: 6,
          averageCognitiveComplexity: 2.3,
          maxCognitiveComplexity: 5,
          averageNcloc: 10,
          averageParameters: 1,
          maxNestingDepth: 2,
          complexityDistribution: { low: 3, moderate: 1, high: 0, veryHigh: 0 },
          averageMaintainabilityIndex: null,
          minMaintainabilityIndex: null,
          maintainabilityDistribution: null,
        },
      },
      newCode: null,
    },
    files: [],
    issues: [],
    rules: [],
    duplications: [],
    tests: null,
    coverageReports: [],
    diagnostics: [],
  };
}

export const condition = (changes: Partial<QualityGateConditionResult>): QualityGateConditionResult => ({
  metric: "coverage",
  scope: "overall",
  operator: "lt",
  threshold: 80,
  actual: 90,
  status: "passed",
  ...changes,
});

export const coverage = (percent: number | null) => ({
  linesToCover: 10,
  coveredLines: 5,
  uncoveredLines: 5,
  conditionsToCover: 0,
  coveredConditions: 0,
  uncoveredConditions: 0,
  lineCoverage: percent,
  branchCoverage: null,
  coverage: percent,
});
