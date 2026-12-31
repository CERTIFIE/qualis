/** A linter whose configuration Qualis can follow. */
export type LinterId = "eslint" | "oxlint" | "dotnet";

/** A linter configuration found in the analysed project. */
export interface LinterConfig {
  linter: LinterId;
  /** Path of the configuration file, relative to the project folder. */
  file: string;
  /** True when reading it means running the project's code (`eslint.config.js`, `oxlint.config.ts`, …). */
  executable: boolean;
}
