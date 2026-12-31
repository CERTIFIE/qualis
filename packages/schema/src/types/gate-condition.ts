// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { GateMetric } from "./gate-metric.js";
import type { GateOperator } from "./gate-operator.js";
import type { MetricScope } from "./metric-scope.js";
import type { NoDataPolicy } from "./no-data-policy.js";
import type { Rating } from "./rating.js";

export interface GateCondition {
  metric: GateMetric;
  scope?: MetricScope;
  operator: GateOperator;
  threshold: number | Rating;
  onNoData?: NoDataPolicy;
}
