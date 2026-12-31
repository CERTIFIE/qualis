import type { AnalysisPhase, Diagnostic } from "@qualis/schema";
import type { Logger } from "@qualis/plugin-api";
import type { AnalyzeOptions, ProgressEvent } from "../analyze-options.js";
import type { ResolvedConfig } from "../config/resolved-config.js";

/** Adds a diagnostic to the report and logs it. */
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
