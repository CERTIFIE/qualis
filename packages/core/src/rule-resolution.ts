import type { ActiveRule } from "@qualis/schema";

/** The rules that run, the files each one skips, and the warnings about the configuration. */
export interface RuleResolution {
  /** Enabled rules, keyed by id. */
  active: Map<string, ActiveRule>;
  /** Glob patterns of files excluded per rule. */
  excludes: Map<string, string[]>;
  warnings: string[];
}
