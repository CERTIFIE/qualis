import type { Rating, Ratings, Report } from "@qualis/schema";
import { ExitCodes } from "../exit-codes.js";
import { EnvironmentSection } from "../report/environment-section.js";
import { MeasureText } from "../report/measure-text.js";
import { SafeText } from "../terminal/safe-text.js";
import { Style } from "../terminal/style.js";
import type { MemberResult } from "./member-result.js";
import { SolutionEnvironment } from "./solution-environment.js";

/** The summary of a solution: worst ratings, weighted coverage and one line per project. */
export class SolutionSummary {
  private static readonly RATINGS: readonly Rating[] = ["A", "B", "C", "D", "E"];

  static text(name: string, results: readonly MemberResult[]): string {
    const reports = SolutionSummary.reports(results);

    return [
      "",
      SolutionSummary.title(name, results.length, reports),
      ...(reports.length > 0 ? [SolutionSummary.measures(reports)] : []),
      "",
      ...SolutionSummary.table(results),
      ...EnvironmentSection.lines(SolutionEnvironment.of(results)),
      "",
    ].join("\n");
  }

  /** The exit code of a solution: 2 when a project has no report, 1 when a quality gate failed (unless `noFail`). */
  static exitCode(results: readonly MemberResult[], noFail: boolean): number {
    const reports = SolutionSummary.reports(results);

    if (reports.length < results.length) {
      return ExitCodes.error;
    }

    const failed = reports.some((r) => r.qualityGate.status === "failed");

    return ExitCodes.ofGate(failed ? "failed" : "passed", noFail);
  }

  private static reports(results: readonly MemberResult[]): Report[] {
    return results.flatMap((r) => r.report ?? []);
  }

  private static title(name: string, projects: number, reports: readonly Report[]): string {
    const missing = projects - reports.length;
    const count = Style.dim(`${projects} projects ·`);
    const errors = missing > 0 ? Style.red(` · ${missing} not analysed`) : "";

    return `${Style.bold(SafeText.line(name))}  ${count} ${SolutionSummary.gates(reports)}${errors}`;
  }

  private static gates(reports: readonly Report[]): string {
    const failing = reports.filter((r) => r.qualityGate.status === "failed");

    if (failing.length === 0) {
      return Style.green(`all ${reports.length} quality gates passed`);
    }

    const names = failing.map((r) => SafeText.line(r.project.name)).join(", ");

    return Style.red(`${failing.length} of ${reports.length} quality gates failing: ${names}`);
  }

  private static measures(reports: readonly Report[]): string {
    const parts = [
      `Reliability ${SolutionSummary.worst(reports, "reliability")}`,
      `Security ${SolutionSummary.worst(reports, "security")}`,
      `Maintainability ${SolutionSummary.worst(reports, "maintainability")} ${Style.dim("(worst of the projects)")}`,
      `Coverage ${SolutionSummary.coverage(reports)}`,
    ];

    return `  ${parts.join(" · ")}`;
  }

  private static worst(reports: readonly Report[], area: keyof Ratings): Rating {
    const order = SolutionSummary.RATINGS;

    return reports
      .map((r) => r.measures.overall.ratings[area])
      .reduce<Rating>((worst, r) => (order.indexOf(r) > order.indexOf(worst) ? r : worst), "A");
  }

  /** The coverage of the projects together, weighted by their lines and conditions. */
  private static coverage(reports: readonly Report[]): string {
    const measured = reports.flatMap((r) => r.measures.overall.coverage ?? []);
    const toCover = measured.reduce((sum, c) => sum + c.linesToCover + c.conditionsToCover, 0);
    const covered = measured.reduce((sum, c) => sum + c.coveredLines + c.coveredConditions, 0);

    if (toCover <= 0) {
      return Style.dim("no coverage report");
    }

    const some = `(weighted, ${measured.length} of ${reports.length} projects with coverage)`;
    const note = measured.length === reports.length ? "(weighted)" : some;

    return `${MeasureText.percent((covered / toCover) * 100)} ${Style.dim(note)}`;
  }

  private static table(results: readonly MemberResult[]): string[] {
    const width = Math.max(7, ...results.map((r) => SafeText.line(r.report?.project.name ?? r.name).length));

    return [
      Style.dim(`  ${"Project".padEnd(width)}  Gate  Rel Sec Mnt  Coverage  Issues  Report`),
      ...results.map((r) => SolutionSummary.row(r, width)),
    ];
  }

  private static row(result: MemberResult, width: number): string {
    const { report, written } = result;

    if (!report) {
      const why = Style.dim(SafeText.line(result.error ?? ""));

      return `  ${SafeText.line(result.name).padEnd(width)}  ${Style.red("error")} ${why}`;
    }

    const { ratings, coverage, issues } = report.measures.overall;
    const file = written.find((w) => w.endsWith(".json")) ?? written[0] ?? "";
    const cells = [
      SafeText.line(report.project.name).padEnd(width),
      report.qualityGate.status === "passed" ? Style.green("✓   ") : Style.red("✗   "),
      [ratings.reliability, ratings.security, ratings.maintainability].map((r) => Style.rating(r)).join("   "),
      MeasureText.percent(coverage?.coverage).padStart(8),
      String(issues.total).padStart(6),
      Style.dim(SafeText.line(file)),
    ];

    return `  ${cells.join("  ")}`;
  }
}
