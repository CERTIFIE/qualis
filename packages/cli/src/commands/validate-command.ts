import { parseArgs } from "node:util";
import { ReportFingerprint, SchemaValidator } from "@qualis/core";
import { ExitCodes } from "../exit-codes.js";
import { ReportFile } from "../report/report-file.js";
import { SolutionReports } from "../solution/solution-reports.js";
import { ShownPath } from "../terminal/shown-path.js";

/** `qualis validate [path]`: validates a report, or the reports of a solution, against the published JSON Schema. */
export class ValidateCommand {
  /** Runs the command; returns the exit code. */
  static run(args: string[]): number {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: { config: { type: "string", short: "c" }, fingerprint: { type: "string" } },
    });
    const [target = ".", ...others] = positionals;

    if (others.length > 0) {
      throw new Error("Usage: qualis validate [report.json | folder]");
    }

    const solution = SolutionReports.find(target, values.config);

    if (solution && values.fingerprint !== undefined) {
      throw new Error("--fingerprint is for one report: pass the report.json delivered with the document");
    }

    return solution
      ? solution.validate()
      : ValidateCommand.report(ReportFile.find(target, values.config), values.fingerprint?.trim().toLowerCase());
  }

  /** `expected` is the fingerprint the data must have, from a copy the caller trusts. */
  private static report(file: string, expected: string | undefined): number {
    const shown = ShownPath.of(file);
    const report = ReportFile.read(file);
    const { valid, errors } = SchemaValidator.validate("report", report);

    if (!valid) {
      process.stderr.write(`${shown}: invalid report\n  ${errors.join("\n  ")}\n`);

      return ExitCodes.error;
    }

    if (ReportFingerprint.check(report) === "mismatch") {
      process.stderr.write(`${shown}: ${SolutionReports.CHANGED}\n`);

      return ExitCodes.error;
    }

    const { value } = ReportFingerprint.of(report);

    if (expected !== undefined && expected !== value) {
      process.stderr.write(`${shown}: these are not the data of fingerprint ${expected}: theirs is ${value}\n`);

      return ExitCodes.error;
    }

    process.stdout.write(`${shown}: valid Qualis report (schema ${report.schemaVersion})\n`);

    if (expected !== undefined || report.fingerprint) {
      process.stdout.write(`Fingerprint (SHA-256): ${value}${expected === undefined ? "" : ", as expected"}\n`);
    }

    return ExitCodes.ok;
  }
}
