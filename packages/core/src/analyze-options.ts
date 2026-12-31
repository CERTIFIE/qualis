import type { NoDataPolicy, PluginInfo } from "@qualis/schema";
import type { Logger } from "@qualis/plugin-api";
import type { ParentConfig } from "./config/parent-config.js";
import type { Clock, FetchLike } from "./dependencies/sources/index.js";

/** What an analysis tells its caller while it runs. */
export type ProgressEvent =
  | { type: "plugins-loaded"; plugins: PluginInfo[] }
  | { type: "command"; command: string; index: number; total: number }
  | { type: "files-discovered"; total: number }
  | { type: "file-analyzed"; path: string; done: number; total: number }
  | { type: "phase"; name: "external issues" | "duplication" | "coverage" | "tests" | "dependencies" | "measures" };

/** How an analysis runs: the project, the overrides of its configuration and what it may run. */
export interface AnalyzeOptions {
  /** Project root. */
  baseDir: string;
  /** Explicit configuration file; otherwise `qualis.config.json` is looked up in `baseDir`. */
  configFile?: string;
  /** Overrides applied on top of the configuration file. */
  overrides?: {
    newCodeReference?: string | null;
    coverageReports?: string[];
    testReports?: string[];
    /** Replaces `tests.run`; `[]` runs no command. */
    testCommands?: string[];
    externalIssueReports?: string[];
    includeSources?: boolean;
    /** `false` skips the dependency check; `offline` uses only the advisory cache. */
    dependencies?: { enabled?: boolean; offline?: boolean };
    /** Policy for the quality gate conditions without data, over `qualityGate.onNoData` (e.g. `fail` for `--strict`). */
    onNoData?: NoDataPolicy;
    /**
     * Policy when neither `onNoData` nor `qualityGate.onNoData` sets one (default `warn`); the CLI passes `fail` in
     * CI, so that a pipeline never passes on data it does not have unless its configuration says so.
     */
    onNoDataDefault?: NoDataPolicy;
  };
  /** Extra trusted directories to resolve plugin packages from (e.g. where the CLI is installed). */
  resolvePluginsFrom?: string[];
  /**
   * Whether the analysed project's own code may run (default false). Trust allows the `tests.run` commands of
   * its configuration, plugins its configuration names by path or command, and plugin packages installed in the
   * project. Without it those commands are skipped (with a warning) and those plugins are refused. Commands
   * passed as `overrides.testCommands` come from the caller and always run.
   */
  trustProject?: boolean;
  /** Solution root whose configuration this project inherits (default: looked up in the parent folders; null: none). */
  parentConfig?: ParentConfig | null;
  /** Validate in-process plugin results against the schema (slower; process plugins are always validated). */
  strictPlugins?: boolean;
  log?: Logger;
  onProgress?: (event: ProgressEvent) => void;
  /** Receives the output of the `tests.run` commands as they write it (default: discarded). */
  onCommandOutput?: (chunk: string) => void;
  /** HTTP client of the dependency check (default: the global `fetch`); for tests. */
  fetch?: FetchLike;
  /** Waits and deadlines of the dependency check (default: the real time); for tests. */
  clock?: Clock;
}
