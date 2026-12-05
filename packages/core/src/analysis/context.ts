import { realpath, stat } from "node:fs/promises";
import path from "node:path";
import fg from "fast-glob";
import type { AnalysisPhase, Diagnostic, PhaseName } from "@qualis/schema";
import type { Logger, LogLevel } from "@qualis/plugin-api";
import type { ResolvedConfig } from "../config.js";
import { isInside } from "../files.js";
import { relativeTo, toPosix } from "../paths.js";
import type { AnalyzeOptions, ProgressEvent } from "../analyze.js";

export type Diag = (level: Diagnostic["level"], source: string, message: string, file?: string) => void;

/** What every phase of an analysis shares: the options, the resolved configuration and the diagnostics. */
export interface RunContext {
  options: AnalyzeOptions;
  overrides: NonNullable<AnalyzeOptions["overrides"]>;
  config: ResolvedConfig;
  baseDir: string;
  diagnostics: Diagnostic[];
  /** Adds a diagnostic to the report and logs it. */
  diag: Diag;
  /** Logger for a plugin: its warnings and errors become diagnostics. */
  pluginLog: (source: string) => Logger;
  progress: (event: ProgressEvent) => void;
  /** Warns about a report that is a symbolic link out of the project. */
  outsideReport: (file: string) => void;
  /** Path of a report for messages: relative to the project when inside it. */
  reportName: (file: string) => string;
  /** Time spent in each phase, in the order they ran. */
  phases: AnalysisPhase[];
}

const silentLogger: Logger = { log: () => undefined };

export function createContext(options: AnalyzeOptions, config: ResolvedConfig): RunContext {
  const log = options.log ?? silentLogger;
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
      diag("warning", "security", "Report not read: symbolic link to a path outside the project. Check why the repository links there.", file),
    reportName: (file) => relativeTo(baseDir, file) ?? toPosix(file),
    phases: [],
  };
}

/** Runs one phase and records how long it took. */
export async function timed<T>(ctx: RunContext, name: PhaseName, run: () => T | Promise<T>): Promise<T> {
  const started = performance.now();

  try {
    return await run();
  } finally {
    ctx.phases.push({ name, durationMs: Math.round(performance.now() - started) });
  }
}

export async function globReports(patterns: string[], baseDir: string, onOutside: (file: string) => void): Promise<string[]> {
  if (patterns.length === 0) {
    return [];
  }

  const found = await fg(patterns, { cwd: baseDir, absolute: true, dot: true, onlyFiles: true, ignore: ["**/node_modules/**"] });
  // Reports are read only from inside the project, even through a symbolic link (see discoverFiles).
  const realBase = await realpath(baseDir);
  const inside: string[] = [];

  for (const file of new Set(found)) {
    if (await isInside(realBase, file)) {
      inside.push(file);
    } else {
      onOutside(toPosix(path.relative(baseDir, file)));
    }
  }

  return inside.sort();
}

/** Reports that are older than `since` (ms), e.g. not rewritten by the `tests.run` commands. */
export async function olderThan(files: string[], since: number): Promise<string[]> {
  const old: string[] = [];

  // One second of tolerance for file systems with a coarse modification time.
  for (const file of files) {
    if ((await stat(file)).mtimeMs < since - 1000) {
      old.push(file);
    }
  }

  return old;
}

export const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

export function intersectSize(a: Set<number>, b: Set<number>): number {
  let n = 0;

  for (const x of a) {
    if (b.has(x)) {
      n++;
    }
  }

  return n;
}
