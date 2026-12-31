import type { Report, TestMeasures } from "@qualis/schema";
import { SafeText } from "../terminal/safe-text.js";
import { Style } from "../terminal/style.js";

type MissingData = Report["analysis"]["missingData"];

/** The tests in the summary of a report, and how to get the tests and the coverage that are missing. */
export class TestsSection {
  static lines(tests: TestMeasures | null, missing: MissingData): string[] {
    const result = tests ? TestsSection.result(tests) : TestsSection.noData(missing);
    const fixes = TestsSection.fixes(missing).flatMap(([what, fix]) =>
      fix ? [Style.yellow(`    ${what}: ${SafeText.line(fix)}`)] : [],
    );

    return [`  Tests           ${result}`, ...fixes];
  }

  private static result(tests: TestMeasures): string {
    const failing = tests.failed + tests.errors;
    const failed = failing > 0 ? Style.red(`, ${failing} failing`) : "";
    const skipped = tests.skipped ? Style.dim(`, ${tests.skipped} skipped`) : "";

    return `${tests.passed}/${tests.total - tests.skipped} passed${failed}${skipped}`;
  }

  private static noData(missing: MissingData): string {
    const why = missing?.tests ? Style.dim(`  ${SafeText.line(missing.tests.message)}`) : "";

    return Style.dim("no data") + why;
  }

  /** What to do for each missing report; one command writes both when the runner can: it is shown once. */
  private static fixes(missing: MissingData): [string, string | undefined][] {
    const tests = missing?.tests;
    const coverage = missing?.coverage;

    if (tests?.runner && coverage?.runner && tests.reason === coverage.reason) {
      return [["Tests and coverage", coverage.fix]];
    }

    return [
      ["Tests", tests?.fix],
      ["Coverage", coverage?.fix],
    ];
  }
}
