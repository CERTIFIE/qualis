import type { MissingData, TestRunnerSuggestion } from "@qualis/schema";
import { FileDiscovery } from "./file-discovery.js";
import type { MissingDataContext } from "./missing-data-context.js";
import type { TestRunnerHint } from "./test-runner-hint.js";

/** Why the tests or the coverage of the report are missing, and how to get them. */
export class MissingDataAdvice {
  /** Why `measures.overall.tests` is null, and how to get it. */
  static tests(reason: "not-configured" | "no-match", patterns: string[], ctx: MissingDataContext): MissingData {
    const base = {
      ...(patterns.length > 0 && { patterns }),
      testFiles: ctx.testFiles,
      ...(ctx.runner && { runner: MissingDataAdvice.suggestion(ctx.runner) }),
    };
    const where =
      patterns.length > 0
        ? `no file matches the test reports ${MissingDataAdvice.list(patterns)}`
        : "no test report is configured (tests.reports)";

    if (ctx.skippedCommands.length > 0) {
      return {
        ...base,
        reason: "not-trusted",
        message: `The tests were not run: tests.run (${MissingDataAdvice.quote(ctx.skippedCommands)}) runs only when the project is trusted, and ${where}.`,
        fix: "Analyse with --trust (or QUALIS_TRUST=1) so that Qualis runs tests.run, or run the tests yourself before the analysis.",
      };
    }

    if (ctx.ranCommands.length > 0) {
      const failed = ctx.failedCommands.length > 0 ? ` (${MissingDataAdvice.quote(ctx.failedCommands)} failed)` : "";

      return {
        ...base,
        reason: "command-failed",
        message: `tests.run ran ${MissingDataAdvice.quote(ctx.ranCommands)}${failed}, but ${where}.`,
        fix: MissingDataAdvice.reportFix(ctx.runner, patterns),
      };
    }

    if (ctx.testFiles === 0 && !ctx.runner) {
      return {
        ...base,
        reason: "no-test-code",
        message: `The project has no test code (tests.sources) and ${where}.`,
        fix: "Add tests: Qualis then reads the JUnit XML or TRX report your test runner writes (tests.reports or --tests).",
      };
    }

    const noun = ctx.testFiles === 1 ? "file" : "files";
    const files =
      ctx.testFiles > 0
        ? `The project has ${ctx.testFiles} test ${noun}, but ${where}`
        : MissingDataAdvice.capitalized(where);

    return {
      ...base,
      reason,
      message: `${files}: Qualis does not run the tests by itself, it reads the JUnit XML or TRX report the test runner writes.`,
      fix: ctx.runner
        ? MissingDataAdvice.runFix(ctx.runner, "tests.reports", ctx.runner.reports, patterns, false)
        : "Make your test runner write a JUnit XML or TRX report and point tests.reports (or --tests) at it.",
    };
  }

  /** Why `measures.overall.coverage` is null, and how to get it. */
  static coverage(
    reason: "not-configured" | "no-match" | "unmatched-files",
    patterns: string[],
    message: string,
    ctx: MissingDataContext,
  ): MissingData {
    const runner = ctx.runner?.coverage ? ctx.runner : null;
    const base = {
      ...(patterns.length > 0 && { patterns }),
      testFiles: ctx.testFiles,
      ...(runner && { runner: MissingDataAdvice.suggestion(runner, true) }),
    };
    const sentence = `${MissingDataAdvice.capitalized(message)}.`;

    if (reason === "unmatched-files") {
      return {
        ...base,
        reason,
        message: sentence,
        fix: "Check the file paths in the reports: they must lead to the analysed files, relative to the project folder or absolute.",
      };
    }

    if (ctx.skippedCommands.length > 0) {
      return {
        ...base,
        reason: "not-trusted",
        message: `${sentence} tests.run (${MissingDataAdvice.quote(ctx.skippedCommands)}) was not run, because the project is not trusted.`,
        fix: "Analyse with --trust (or QUALIS_TRUST=1) so that Qualis runs tests.run, or run the tests with coverage yourself before the analysis.",
      };
    }

    if (ctx.testFiles === 0 && !ctx.runner) {
      return {
        ...base,
        reason: "no-test-code",
        message: `${sentence} The project has no test code (tests.sources).`,
        fix: "Add tests and make them write a coverage report (LCOV, Cobertura, OpenCover, JaCoCo, Clover or Go).",
      };
    }

    return {
      ...base,
      reason: ctx.ranCommands.length > 0 ? "command-failed" : reason,
      message: sentence,
      fix: runner?.coverage
        ? MissingDataAdvice.runFix(runner, "coverage.reports", runner.coverage.reports, patterns, true)
        : "Make your tests write a coverage report (LCOV, Cobertura, OpenCover, JaCoCo, Clover or Go) and point coverage.reports (or --coverage) at it.",
    };
  }

  private static quote(commands: string[]): string {
    return commands.map((c) => `"${c}"`).join(", ");
  }

  private static list(patterns: string[]): string {
    return patterns.join(", ");
  }

  private static capitalized(text: string): string {
    return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
  }

  /** The command of a runner, with its coverage arguments when asked for and it has some. */
  private static command(runner: TestRunnerHint, withCoverage: boolean): string {
    return withCoverage && runner.coverage ? `${runner.command} ${runner.coverage.args}` : runner.command;
  }

  private static suggestion(runner: TestRunnerHint, withCoverage = false): TestRunnerSuggestion {
    const reports = withCoverage && runner.coverage ? runner.coverage.reports : runner.reports;

    return {
      name: runner.runner,
      command: MissingDataAdvice.command(runner, withCoverage),
      reports,
      ...(runner.note && { note: runner.note }),
    };
  }

  /** `reports` that none of `patterns` matches: what to add to the configuration. */
  private static uncovered(reports: string[], patterns: string[]): string[] {
    const matches = FileDiscovery.matcher(patterns);

    return reports.filter((r) => !matches(r.replace(/\*/g, "x")));
  }

  /** How to make tests.run write a report, after it ran without one. */
  private static reportFix(runner: TestRunnerHint | null, patterns: string[]): string {
    if (!runner) {
      return "Make tests.run write a JUnit XML or TRX report that tests.reports matches; the diagnostics of the analysis show the output of the command.";
    }

    const add =
      MissingDataAdvice.uncovered(runner.reports, patterns).length > 0
        ? `, and add ${MissingDataAdvice.list(runner.reports)} to tests.reports.`
        : ".";

    return `Make tests.run write a report, for example: ${runner.command}${add}`;
  }

  private static runFix(
    runner: TestRunnerHint,
    key: "tests.reports" | "coverage.reports",
    reports: string[],
    patterns: string[],
    withCoverage: boolean,
  ): string {
    const add = MissingDataAdvice.uncovered(reports, patterns);
    const addition = add.length > 0 ? `, and add ${MissingDataAdvice.list(add)} to ${key}` : "";
    const note = runner.note ? ` The command ${runner.note}.` : "";

    return (
      `Run the tests with a report before the analysis, in the project folder: ${MissingDataAdvice.command(runner, withCoverage)}` +
      `${addition}. Or set tests.run to that command and analyse with --trust, so that Qualis runs it.${note}`
    );
  }
}
