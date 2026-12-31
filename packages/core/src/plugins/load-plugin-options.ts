import type { Logger } from "@qualis/plugin-api";

/** Where a plugin is loaded from, and whether the analysed project may provide its code. */
export interface LoadPluginOptions {
  /** Project root; relative module paths and process `cwd` resolve against it. */
  baseDir: string;
  /** Trusted directories to resolve bare module specifiers from (e.g. the CLI's install dir), before Qualis's own. */
  resolveFrom?: string[];
  /**
   * Whether the analysed project may provide plugin code: modules named by a path, `command` plugins and
   * packages installed in the project. Default false: only bare specifiers resolved from `resolveFrom` or from
   * Qualis's own installation are loaded, anything else throws an UntrustedPluginError.
   */
  trustProject?: boolean;
  /** Validate every in-process plugin result against the schema (always done for process plugins). */
  validateModuleResults?: boolean;
  log: Logger;
}
