import type { Report } from "@qualis/schema";

/** The exit codes of qualis (docs/content/cli.md). */
export class ExitCodes {
  static readonly ok = 0;
  static readonly gateFailed = 1;
  static readonly error = 2;

  /** The exit code of a quality gate; `noFail` is --no-fail. */
  static ofGate(status: Report["qualityGate"]["status"], noFail: boolean): number {
    return status === "failed" && !noFail ? ExitCodes.gateFailed : ExitCodes.ok;
  }
}
