// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
export interface QualityGateConditionResult {
  metric:
    | "reliabilityRating"
    | "securityRating"
    | "maintainabilityRating"
    | "issues"
    | "blockerIssues"
    | "criticalIssues"
    | "majorIssues"
    | "bugs"
    | "vulnerabilities"
    | "securityHotspots"
    | "codeSmells"
    | "technicalDebtMinutes"
    | "debtRatio"
    | "coverage"
    | "lineCoverage"
    | "branchCoverage"
    | "duplicatedLinesDensity"
    | "testFailures"
    | "testSuccessDensity"
    | "failedFiles"
    | "uncheckedDependencies";
  scope: "overall" | "new";
  operator: "gt" | "lt";
  threshold: number | ("A" | "B" | "C" | "D" | "E");
  actual: number | null | ("A" | "B" | "C" | "D" | "E");
  status: "passed" | "failed" | "no-data";
  /**
   * Set when the condition had no data: the policy that applied (fail turns the status into failed). Conditions that do not apply to the analysis (new code on the reference branch, or new code disabled) get ignore.
   */
  onNoData?: "ignore" | "warn" | "fail";
  /**
   * Set when the condition had no data: why, in words.
   */
  reason?: string;
}
