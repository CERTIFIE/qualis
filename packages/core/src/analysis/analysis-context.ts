import type { Diagnostic, PhaseName } from "@qualis/schema";
import type { Logger, LogLevel } from "@qualis/plugin-api";
import type { AnalyzeOptions } from "../analyze-options.js";
import type { ResolvedConfig } from "../config/resolved-config.js";
import { PosixPaths } from "../posix-paths.js";
import type { Diag, RunContext } from "./run-context.js";

/** Creates the context the phases of an analysis share, and times the phases. */
export class AnalysisContext {
  private static readonly SILENT: Logger = { log: () => undefined };

  static create(options: AnalyzeOptions, config: ResolvedConfig): RunContext {
    const log = options.log ?? AnalysisContext.SILENT;
    const diagnostics: Diagnostic[] = [];
    const diag: Diag = (level, source, message, file) => {
      diagnostics.push({ level, source, message, ...(file !== undefined && { path: file }) });
      log.log(level === "warning" ? "warning" : level, file ? `${file}: ${message}` : message);
    };
    const baseDir = config.baseDir;

    return {
      options,
      overrides: options.overrides ?? {},
      config,
      baseDir,
      diagnostics,
      diag,
      pluginLog: (source) => ({
        log: (level: LogLevel, message: string) => {
          if (level === "warning" || level === "error") {
            diag(level, source, message);
          } else {
            log.log(level, `[${source}] ${message}`);
          }
        },
      }),
      progress: options.onProgress ?? (() => undefined),
      outsideReport: (file) =>
        diag(
          "warning",
          "security",
          "Report not read: symbolic link to a path outside the project. Check why the repository links there.",
          file,
        ),
      reportName: (file) => PosixPaths.relativeTo(baseDir, file) ?? PosixPaths.toPosix(file),
      phases: [],
    };
  }

  /** Runs one phase and records how long it took; the parts of a phase that runs in more than one add up. */
  static async timed<T>(ctx: RunContext, name: PhaseName, run: () => T | Promise<T>): Promise<T> {
    const started = performance.now();

    try {
      return await run();
    } finally {
      const durationMs = Math.round(performance.now() - started);
      const phase = ctx.phases.find((p) => p.name === name);

      if (phase) {
        phase.durationMs += durationMs;
      } else {
        ctx.phases.push({ name, durationMs });
      }
    }
  }
}
