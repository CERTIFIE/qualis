import type { GateMetric, QualityGateConditionResult } from "@qualis/schema";

/** What a gate needed and did not have: the reports of the tests or of the coverage, or a measure. */
export type GateSource = "test" | "coverage" | GateMetric;

/** Why a quality gate fails, in no language: `GateReasons` writes it. */
export interface GateReason {
  /** What was not measured; empty when a condition was, and failed. */
  missing: readonly GateSource[];
  /** The condition that failed on its value. */
  condition: QualityGateConditionResult | null;
}
