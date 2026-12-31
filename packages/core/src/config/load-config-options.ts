import type { ParentConfig } from "./parent-config.js";

/** How the configuration of a project is loaded. */
export interface LoadConfigOptions {
  /**
   * The solution root's configuration this project inherits as a member. `undefined` (default): looked up in the
   * parent folders, so a member analysed on its own gets the same settings as in the solution; `null`: none.
   */
  parent?: ParentConfig | null;
}
