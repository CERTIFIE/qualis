import { parseArgs } from "node:util";
import type { Report } from "@qualis/schema";
import { EvidencePackage, type EvidenceOptions } from "../evidence/evidence-package.js";
import { RebuildCost } from "../evidence/rebuild-cost.js";
import { ExitCodes } from "../exit-codes.js";
import { Notices } from "../report/notices.js";
import { ReportFile } from "../report/report-file.js";
import { SolutionReports } from "../solution/solution-reports.js";
import { SafeText } from "../terminal/safe-text.js";
import { ShownPath } from "../terminal/shown-path.js";
import { Style } from "../terminal/style.js";

/** `qualis evidence [path]`: writes the compliance evidence of the latest analysis, as HTML and PDF. */
export class EvidenceCommand {
  private static readonly FORMATS = ["html", "pdf"] as const;

  /** Runs the command; returns the exit code. */
  static async run(args: string[]): Promise<number> {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: {
        config: { type: "string", short: "c" },
        output: { type: "string", short: "o" },
        format: { type: "string", short: "f" },
        template: { type: "string" },
        issues: { type: "boolean" },
        estimate: { type: "boolean" },
        "day-rate": { type: "string" },
      },
    });
    const [target = ".", ...others] = positionals;

    if (others.length > 0) {
      throw new Error("Usage: qualis evidence [report.json | folder]");
    }

    const options: EvidenceOptions = {
      formats: EvidenceCommand.formats(values.format),
      allIssues: Boolean(values.issues),
      dayRate: EvidenceCommand.dayRate(Boolean(values.estimate), values["day-rate"]),
      ...(values.output !== undefined && { output: values.output }),
      ...(values.template !== undefined && { template: values.template }),
    };
    const solution = SolutionReports.find(target, values.config);

    if (!solution) {
      await EvidenceCommand.write(ReportFile.find(target, values.config), options);

      return ExitCodes.ok;
    }

    if (options.output !== undefined) {
      throw new Error(
        "--output is for one project: on a solution the evidence of each project goes next to its report",
      );
    }

    return EvidenceCommand.writeAll(solution.reportFiles(), options);
  }

  /** The evidence of every project of a solution; a project that has none does not stop the others. */
  private static async writeAll(
    files: ReturnType<SolutionReports["reportFiles"]>,
    options: EvidenceOptions,
  ): Promise<number> {
    let code: number = ExitCodes.ok;

    for (const { file, problem } of files) {
      try {
        if (problem !== null) {
          throw new Error(`${ShownPath.of(file)}: ${problem}`);
        }

        await EvidenceCommand.write(file, options);
      } catch (error) {
        process.stderr.write(Notices.error((error as Error).message));
        code = ExitCodes.error;
      }
    }

    return code;
  }

  private static async write(file: string, options: EvidenceOptions): Promise<void> {
    const { report, written } = await EvidencePackage.write(file, options);

    process.stdout.write(`\nCompliance evidence of ${Style.bold(SafeText.line(report.project.name))}\n`);
    process.stdout.write(`Fingerprint (SHA-256): ${report.fingerprint?.value}\n`);

    for (const line of [...written.map((f) => ShownPath.of(f)), ""]) {
      process.stdout.write(`${SafeText.line(line)}\n`);
    }

    for (const warning of EvidenceCommand.warnings(report)) {
      const text = Style.yellow(`warning: ${warning}`);

      process.stderr.write(`${text}\n`);
    }
  }

  private static warnings(report: Report): string[] {
    const { vcs } = report.analysis;
    const warnings: string[] = [];

    if (!vcs?.revision) {
      warnings.push("the analysis is not tied to a git commit, and the document says so");
    } else if (vcs.dirty) {
      warnings.push(
        "the files had uncommitted changes: the document says so. Commit, analyse and run qualis evidence again to tie it to a commit",
      );
    }

    if (report.files.some((f) => f.source !== undefined)) {
      warnings.push("report.json contains the source code (--include-sources): give it only to who may read the code");
    }

    return warnings;
  }

  /** The daily rate of the rebuilding cost; null when it was not asked for. A rate asks for it by itself. */
  private static dayRate(estimate: boolean, rate: string | undefined): number | null {
    if (rate === undefined) {
      return estimate ? RebuildCost.DEFAULT_DAY_RATE : null;
    }

    const value = /^\d{1,7}(\.\d{1,2})?$/.test(rate) ? Number(rate) : 0;

    if (value <= 0) {
      throw new Error(`--day-rate: "${rate}" is not an amount in dollars, such as 500`);
    }

    return value;
  }

  private static formats(list: string | undefined): EvidenceOptions["formats"] {
    const names = (list ?? "html,pdf").split(",").map((name) => name.trim());
    const unknown = names.find((name) => !EvidenceCommand.FORMATS.some((f) => f === name));

    if (unknown !== undefined) {
      throw new Error(`Unknown format "${unknown}" (use html, pdf)`);
    }

    return EvidenceCommand.FORMATS.filter((f) => names.includes(f));
  }
}
