import { existsSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { ConfigFiles, ReportFingerprint, SchemaValidator, SolutionConfig, SolutionIndexFile } from "@qualis/core";
import type { QualisConfig, Report } from "@qualis/schema";
import { ExitCodes } from "../exit-codes.js";
import { IssueLines } from "../report/issue-lines.js";
import { ReportFile } from "../report/report-file.js";
import { SafeText } from "../terminal/safe-text.js";
import { ShownPath } from "../terminal/shown-path.js";
import type { FoundSolution } from "./found-solution.js";
import type { MemberResult } from "./member-result.js";
import { SolutionSummary } from "./solution-summary.js";

/** The reports of a solution that was analysed, for `validate` and `result` on its root. */
export class SolutionReports {
  /** What is said of a report whose data no longer match the fingerprint it carries. */
  static readonly CHANGED = "the data do not match the fingerprint: the report was changed after the analysis";

  private constructor(private readonly solution: FoundSolution) {}

  /**
   * The solution a folder is the root of: its `<output>/solution.json`, when the folder is configured as a solution,
   * or when it has no report of its own. Null for a file, or a folder that is a project.
   */
  static find(target: string, configFile?: string): SolutionReports | null {
    const dir = path.resolve(target);

    if (!existsSync(dir) || !statSync(dir).isDirectory()) {
      return null;
    }

    const configPath = configFile ? path.resolve(configFile) : ConfigFiles.find(dir);
    const config: QualisConfig = configPath && existsSync(configPath) ? ConfigFiles.read(configPath) : {};
    const outputDir = config.output?.dir ?? ".qualis";
    const index = SolutionIndexFile.read(dir, outputDir);

    if (!index || (SolutionReports.hasOwnReport(dir, outputDir) && !SolutionConfig.isSolution(config))) {
      return null;
    }

    return new SolutionReports({
      dir,
      file: SolutionIndexFile.path(dir, outputDir),
      index,
      members: index.members.map((m) => ({
        path: m.path,
        name: m.name,
        report: path.resolve(dir, m.report ?? `${m.path}/.qualis/report.json`),
      })),
    });
  }

  /** Validates solution.json and every member's report; returns the exit code: 0 when all are valid, else 2. */
  validate(): number {
    const valid = [this.validateIndex(), ...this.solution.members.map((m) => this.validateReport(m.report))];

    return valid.every(Boolean) ? ExitCodes.ok : ExitCodes.error;
  }

  /** Prints the solution summary from each member's latest report; returns the exit code. */
  result(options: { issues: boolean; json: boolean; noFail: boolean }): number {
    const results = this.solution.members.map((m) => this.memberResult(m));

    if (options.json) {
      process.stdout.write(`${JSON.stringify(this.json(results), null, 2)}\n`);
    } else {
      if (options.issues) {
        SolutionReports.printIssues(results);
      }

      process.stdout.write(SolutionSummary.text(this.solution.index.name, results));
    }

    return SolutionSummary.exitCode(results, options.noFail);
  }

  /** Each project's latest report, with why it cannot be read when it cannot. */
  reportFiles(): { file: string; problem: string | null }[] {
    return this.solution.members.map(({ report }) => ({ file: report, problem: this.unreadable(report) }));
  }

  private validateIndex(): boolean {
    const { file, index, members } = this.solution;
    const { valid, errors } = SchemaValidator.validate("solution", index);

    if (valid) {
      process.stdout.write(
        `${SolutionReports.shown(file)}: valid solution index "${index.name}" (${members.length} projects)\n`,
      );
    } else {
      process.stderr.write(`${SolutionReports.shown(file)}: invalid solution index\n  ${errors.join("\n  ")}\n`);
    }

    return valid;
  }

  private validateReport(file: string): boolean {
    const shown = SolutionReports.shown(file);
    const { report, error } = this.read(file);

    if (error !== undefined) {
      process.stderr.write(`${shown}: ${error}\n`);

      return false;
    }

    const { valid, errors } = SchemaValidator.validate("report", report);

    if (valid && report && ReportFingerprint.check(report) === "mismatch") {
      process.stderr.write(`${shown}: ${SolutionReports.CHANGED}\n`);

      return false;
    }

    if (valid) {
      process.stdout.write(`${shown}: valid Qualis report (schema ${report?.schemaVersion})\n`);
    } else {
      process.stderr.write(`${shown}: invalid report\n  ${errors.join("\n  ")}\n`);
    }

    return valid;
  }

  private memberResult(member: FoundSolution["members"][number]): MemberResult {
    const { report, error } = this.read(member.report);
    const read = { path: member.path, name: member.name, written: [SolutionReports.shown(member.report)] };

    return ReportFile.isReport(report)
      ? { ...read, report }
      : { ...read, report: null, error: error ?? "not a Qualis report" };
  }

  /** Reads a member's report; the solution.json that names it comes from the folder, so it must stay inside. */
  private read(file: string): { report: Report | null; error?: string } {
    const problem = this.unreadable(file);

    if (problem !== null) {
      return { report: null, error: problem };
    }

    try {
      return { report: ReportFile.read(file) };
    } catch (error) {
      return { report: null, error: (error as Error).message };
    }
  }

  /** Why a member's report cannot be read; null when it can. */
  private unreadable(file: string): string | null {
    if (!existsSync(file)) {
      return "no report: analyse it";
    }

    return SolutionReports.isInside(this.solution.dir, file)
      ? null
      : "the report is outside the solution folder: not read";
  }

  private json(results: readonly MemberResult[]) {
    const { index, file } = this.solution;

    return {
      solution: { name: index.name, index: SolutionReports.shown(file) },
      members: results.map(({ path: folder, report, written: [shown], error }) => {
        if (!report) {
          return { path: folder, report: shown, error };
        }

        const { project, analysis, qualityGate, measures, environment } = report;

        return { path: folder, report: shown, project, analysis, qualityGate, measures, environment };
      }),
    };
  }

  private static printIssues(results: readonly MemberResult[]): void {
    for (const { path: folder, report } of results) {
      if (report?.issues.length) {
        process.stdout.write(`${IssueLines.text(report.issues, folder)}\n`);
      }
    }
  }

  private static hasOwnReport(dir: string, outputDir: string): boolean {
    return [dir, path.resolve(dir, outputDir)].some((folder) => existsSync(path.join(folder, "report.json")));
  }

  private static shown(file: string): string {
    return SafeText.line(ShownPath.of(file));
  }

  /** Whether `file`, symbolic links resolved, is inside `root`. */
  private static isInside(root: string, file: string): boolean {
    const relative = path.relative(realpathSync(root), realpathSync(file));

    return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
  }
}
