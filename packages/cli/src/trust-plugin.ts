import type { PluginReference } from "@qualis/schema";

/** A plugin whose code the analysed project provides. */
export interface TrustPlugin {
  /** The plugin as the configuration names it, with its options and its environment. */
  reference: PluginReference;
  /** The files its code starts from, relative to the project; empty when they are not known. */
  files: string[];
}
