import type { MissingData, TestRunnerSuggestion } from "@qualis/schema";
import { matcher } from "./files.js";
import type { TestRunnerHint } from "./test-runners.js";

/** What the analysis knows about the project's tests when a report is missing. */
export interface MissingDataContext {
  runner: TestRunnerHint | null;
  /** Test source files found (`tests.sources`). */
  testFiles: number;
  /** `tests.run` commands skipped because the project is not trusted. */
  skippedCommands: string[];
  /** `tests.run` commands that ran. */
  ranCommands: string[];
  /** Those of them that failed or exited with an error. */
  failedCommands: string[];
}

const quote = (commands: string[]) => commands.map((c) => `"${c}"`).join(", ");
const list = (patterns: string[]) => patterns.join(", ");

function suggestion(runner: TestRunnerHint, withCoverage = false): TestRunnerSuggestion {
  const command = withCoverage && runner.coverage ? `${runner.command} ${runner.coverage.args}` : runner.command;
  const reports = withCoverage && runner.coverage ? runner.coverage.reports : runner.reports;

  return { name: runner.runner, command, reports, ...(runner.note && { note: runner.note }) };
}

/** `reports` that none of `patterns` matches: what to add to the configuration. */
function uncovered(reports: string[], patterns: string[]): string[] {
  const matches = matcher(patterns);

  return reports.filter((r) => !matches(r.replace(/\*/g, "x")));
}

function runFix(runner: TestRunnerHint, key: "tests.reports" | "coverage.reports", reports: string[], patterns: string[], withCoverage: boolean): string {
  const command = withCoverage && runner.coverage ? `${runner.command} ${runner.coverage.args}` : runner.command;
  const add = uncovered(reports, patterns);

  return (
    `Run the tests with a report before the analysis, in the project folder: ${command}` +
    (add.length > 0 ? `, and add ${list(add)} to ${key}` : "") +
    `. Or set tests.run to that command and analyse with --trust, so that Qualis runs it.` +
    (runner.note ? ` The command ${runner.note}.` : "")
  );
}

/** Why `measures.overall.tests` is null, and how to get it. */
export function missingTests(reason: "not-configured" | "no-match", patterns: string[], ctx: MissingDataContext): MissingData {
  const base = { ...(patterns.length > 0 && { patterns }), testFiles: ctx.testFiles, ...(ctx.runner && { runner: suggestion(ctx.runner) }) };
  const where = patterns.length > 0 ? `no file matches the test reports ${list(patterns)}` : "no test report is configured (tests.reports)";

  if (ctx.skippedCommands.length > 0) {
    return {
      ...base,
      reason: "not-trusted",
      message: `The tests were not run: tests.run (${quote(ctx.skippedCommands)}) runs only when the project is trusted, and ${where}.`,
      fix: "Analyse with --trust (or QUALIS_TRUST=1) so that Qualis runs tests.run, or run the tests yourself before the analysis.",
    };
  }

  if (ctx.ranCommands.length > 0) {
    const failed = ctx.failedCommands.length > 0 ? ` (${quote(ctx.failedCommands)} failed)` : "";

    return {
      ...base,
      reason: "command-failed",
      message: `tests.run ran ${quote(ctx.ranCommands)}${failed}, but ${where}.`,
      fix: ctx.runner
        ? `Make tests.run write a report, for example: ${ctx.runner.command}` +
          (uncovered(ctx.runner.reports, patterns).length > 0 ? `, and add ${list(ctx.runner.reports)} to tests.reports.` : ".")
        : "Make tests.run write a JUnit XML or TRX report that tests.reports matches; the diagnostics of the analysis show the output of the command.",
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

  const files = ctx.testFiles > 0 ? `The project has ${ctx.testFiles} test file${ctx.testFiles === 1 ? "" : "s"}, but ${where}` : `${where[0]!.toUpperCase()}${where.slice(1)}`;

  return {
    ...base,
    reason,
    message: `${files}: Qualis does not run the tests by itself, it reads the JUnit XML or TRX report the test runner writes.`,
    fix: ctx.runner
      ? runFix(ctx.runner, "tests.reports", ctx.runner.reports, patterns, false)
      : "Make your test runner write a JUnit XML or TRX report and point tests.reports (or --tests) at it.",
  };
}

/** Why `measures.overall.coverage` is null, and how to get it. */
export function missingCoverage(
  reason: "not-configured" | "no-match" | "unmatched-files",
  patterns: string[],
  message: string,
  ctx: MissingDataContext,
): MissingData {
  const runner = ctx.runner?.coverage ? ctx.runner : null;
  const base = { ...(patterns.length > 0 && { patterns }), testFiles: ctx.testFiles, ...(runner && { runner: suggestion(runner, true) }) };
  const sentence = `${message[0]!.toUpperCase()}${message.slice(1)}.`;

  if (reason === "unmatched-files") {
    return { ...base, reason, message: sentence, fix: "Check the file paths in the reports: they must lead to the analysed files, relative to the project folder or absolute." };
  }

  if (ctx.skippedCommands.length > 0) {
    return {
      ...base,
      reason: "not-trusted",
      message: `${sentence} tests.run (${quote(ctx.skippedCommands)}) was not run, because the project is not trusted.`,
      fix: "Analyse with --trust (or QUALIS_TRUST=1) so that Qualis runs tests.run, or run the tests with coverage yourself before the analysis.",
    };
  }

  if (ctx.testFiles === 0 && !ctx.runner) {
    return { ...base, reason: "no-test-code", message: `${sentence} The project has no test code (tests.sources).`, fix: "Add tests and make them write a coverage report (LCOV, Cobertura, OpenCover, JaCoCo, Clover or Go)." };
  }

  return {
    ...base,
    reason: ctx.ranCommands.length > 0 ? "command-failed" : reason,
    message: sentence,
    fix: runner
      ? runFix(runner, "coverage.reports", runner.coverage!.reports, patterns, true)
      : "Make your tests write a coverage report (LCOV, Cobertura, OpenCover, JaCoCo, Clover or Go) and point coverage.reports (or --coverage) at it.",
  };
}
