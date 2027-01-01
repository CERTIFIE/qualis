import { findExecutable } from "@qualis/plugin-api";
import type { Diagnostic, Report } from "@qualis/schema";
import type { ResolvedConfig } from "../config/resolved-config.js";

/** Whether the result of an analysis can stand for the one of a new analysis of the same inputs. */
export class ReusableReport {
  /** Who warns about what is in the inputs: the same inputs give the same warnings. */
  private static readonly SETTLED = new Set(["core", "config", "security", "quality-gate", "dependencies"]);

  /** What the plugins say of a program that is not installed: `runTool` of the plugin API, and the Roslyn pack. */
  private static readonly NOT_FOUND = /the `([\w.-]+)` command was not found/;

  /** What the plugins say when they would run code of a project that is not trusted: trust is in the inputs. */
  private static readonly NOT_TRUSTED = "the project is not trusted";

  /**
   * False when a new analysis could find more: something failed (a command, a plugin, a file, an advisory database), or
   * the known vulnerabilities are older than `dependencies.cacheHours`, or an accepted one expired meanwhile.
   */
  static is(report: Report, config: ResolvedConfig, now: Date = new Date()): boolean {
    return (
      !report.diagnostics.some((d) => ReusableReport.isFailure(d)) &&
      ReusableReport.hasCurrentAdvisories(report, config, now)
    );
  }

  /** An error, or a warning about the run and not about a file. */
  private static isFailure({ level, source, path, message }: Diagnostic): boolean {
    if (level !== "warning") {
      return level === "error";
    }

    return path === undefined && !ReusableReport.SETTLED.has(source) && !ReusableReport.isStillSkipped(message);
  }

  /** Whether the rules of a plugin were skipped for a reason that still holds: no trust, or a program still missing. */
  private static isStillSkipped(message: string): boolean {
    const program = ReusableReport.NOT_FOUND.exec(message)?.[1];

    return program === undefined ? message.includes(ReusableReport.NOT_TRUSTED) : findExecutable(program) === undefined;
  }

  private static hasCurrentAdvisories(report: Report, config: ResolvedConfig, now: Date): boolean {
    const { dependencies } = report;

    if (!dependencies) {
      return true;
    }

    const { offline, cacheHours, ignore } = config.dependencies;
    const finished = new Date(report.analysis.finishedAt);
    const age = now.getTime() - finished.getTime();
    const hasExpired = ignore.some(({ until }) => until && new Date(until) >= finished && new Date(until) < now);
    const isComplete = dependencies.sources.every(
      ({ status, staleSince }) => (status === "ok" || status === "disabled") && !staleSince,
    );

    return age >= 0 && age < cacheHours * 3_600_000 && !hasExpired && (offline || isComplete);
  }
}
