import type { TestMeasures, TestSuite } from "@qualis/schema";

/** The test measures of the report. */
export class TestSummary {
  /** Totals of the suites; the success density counts executed tests only (skipped ones are not executed). */
  static measures(suites: readonly TestSuite[]): TestMeasures {
    const sum = (field: "tests" | "failed" | "errors" | "skipped" | "durationMs") =>
      suites.reduce((s, suite) => s + suite[field], 0);
    const total = sum("tests");
    const failed = sum("failed");
    const errors = sum("errors");
    const skipped = sum("skipped");
    const executed = total - skipped;
    const passed = executed - failed - errors;

    return {
      total,
      passed,
      failed,
      errors,
      skipped,
      durationMs: sum("durationMs"),
      successDensity: executed === 0 ? null : Math.round((passed / executed) * 1000) / 10,
    };
  }
}
