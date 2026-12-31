/**
 * What the check found, said so that the plugin's author can fix it: an `error` breaks the contract; a `warning`
 * is something the check could not verify, such as a rule without examples.
 */
export type PluginCheckFinding = { level: "error" | "warning"; message: string };

/** What `qualis plugin check` found: the problems, and the rules whose examples ran. */
export interface PluginCheckReport {
  findings: PluginCheckFinding[];
  checked: string[];
}
