import type { LinterId } from "./linter-config.js";

/** How a linter sets a rule: off, or on at one of its levels. */
export type LinterSetting = "off" | "info" | "warn" | "error";

/** What the analysed project's linter configuration says about a Qualis rule. */
export interface LinterDecision {
  linter: LinterId;
  /** The configuration file that decides, relative to the project folder. */
  file: string;
  /** The setting of the equivalent rules; null when the configuration could not be read (not trusted, invalid). */
  setting: LinterSetting | null;
}
