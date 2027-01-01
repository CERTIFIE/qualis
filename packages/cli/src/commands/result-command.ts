import { parseArgs } from "node:util";
import type { Report } from "@qualis/schema";
import { ExitCodes } from "../exit-codes.js";
import { IssueLines } from "../report/issue-lines.js";
import { ReportFile } from "../report/report-file.js";
import { ReportSummary } from "../report/report-summary.js";
import { SolutionReports } from "../solution/solution-reports.js";
import { ShownPath } from "../terminal/shown-path.js";
import { Style } from "../terminal/style.js";

type Options = { issues: boolean; json: boolean; noFail: boolean };

/** `qualis result [path]`: prints the result of the latest analysis from its report. */
export class ResultCommand {
  /** Runs the command; returns the exit code. */
  static run(args: string[]): number {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: {
        config: { type: "string", short: "c" },
        issues: { type: "boolean" },
        json: { type: "boolean" },
        "no-fail": { type: "boolean" },
      },
    });
    const [target = ".", ...others] = positionals;

    if (others.length > 0) {
      throw new Error("Usage: qualis result [report.json | folder]");
    }

    const options = {
      issues: Boolean(values.issues),
      json: Boolean(values.json),
      noFail: Boolean(values["no-fail"]),
    };
    const solution = SolutionReports.find(target, values.config);

    return solution ? solution.result(options) : ResultCommand.report(ReportFile.find(target, values.config), options);
  }

  private static report(file: string, options: Options): number {
    const shown = ShownPath.of(file);
    const report = ReportFile.read(file);

    if (!ReportFile.isReport(report)) {
      throw new Error(`${shown} is not a Qualis report (run "qualis validate ${shown}" for details)`);
    }

    if (options.json) {
      const { project, analysis, qualityGate, measures, environment } = report;
      const result = { report: shown, project, analysis, qualityGate, measures, environment };

      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    } else {
      if (options.issues && report.issues.length > 0) {
        process.stdout.write(`${IssueLines.text(report.issues)}\n`);
      }

      process.stdout.write(`\n${Style.dim(ResultCommand.when(report.analysis))}\n`);
      process.stdout.write(ReportSummary.text(report, [shown]));
    }

    return ExitCodes.ofGate(report.qualityGate.status, options.noFail);
  }

  /** When the analysis ended, and on which commit. */
  private static when({ finishedAt, vcs }: Report["analysis"]): string {
    const date = `Analysis of ${new Date(finishedAt).toLocaleString()}`;

    if (!vcs) {
      return date;
    }

    const commit = [vcs.branch, vcs.revision?.slice(0, 7)].filter(Boolean).join(" ");

    return `${date} · ${commit}${vcs.dirty ? " (uncommitted changes)" : ""}`;
  }
}
