import type { TrustPlugin } from "./trust-plugin.js";

/** What the analysed project's configuration asks to run. */
export interface TrustRequest {
  /** Folder of the project, relative to the analysed folder ("" for the folder itself). */
  project: string;
  commands: string[];
  plugins: string[];
  /** The plugins the project provides, also its own copies of the bundled ones, which a trusted project loads first. */
  pluginCode?: TrustPlugin[];
  /** Bundled plugins that would build the project, running its build files (e.g. Roslyn with MSBuild). */
  builds?: string[];
  /** Executable linter configurations (paths relative to the project) whose rule settings Qualis would read by running them. */
  linters?: string[];
}
