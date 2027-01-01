import type { Diagnostic, Report } from "@qualis/schema";
import type { ResolvedConfig } from "../config/resolved-config.js";

/** Whether the result of an analysis can stand for the one of a new analysis of the same inputs. */
export class ReusableReport {
  /** Who warns about what is in the inputs: the same inputs give the same warnings. */
  private static readonly SETTLED = new Set(["core", "config", "security", "quality-gate", "dependencies"]);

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
  private static isFailure({ level, source, path }: Diagnostic): boolean {
    return level === "error" || (level === "warning" && path === undefined && !ReusableReport.SETTLED.has(source));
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
