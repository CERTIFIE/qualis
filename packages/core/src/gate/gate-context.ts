import type { NoDataPolicy } from "@qualis/schema";

/** Why data is missing, to explain and classify the conditions without data. */
export interface GateContext {
  /** Policy for the conditions without data that overrides `qualityGate.onNoData` (e.g. `--strict`). */
  onNoData?: NoDataPolicy;
  /**
   * Policy when neither `onNoData` nor the gate sets one (default `warn`; `fail` in CI). It does not apply to missing
   * test results and coverage, which then only warn.
   */
  onNoDataDefault?: NoDataPolicy;
  /** Why there is no new code, when there is none. */
  newCode?: { status: "disabled" | "reference-branch" | "unavailable"; message: string } | null;
  /** Why there is no coverage, when there is none. */
  coverage?: string | null;
  /** Why there are no test results, when there are none. */
  tests?: string | null;
  /**
   * Why the vulnerabilities of the dependencies are not all known (sources unreachable, offline without cache),
   * when they are not. A security condition that passes then says so: it passes on what could be checked only.
   */
  dependencies?: string | null;
}
