// Types the schemas imply but do not name, derived from the generated ones.
import type { PluginReference, ProcessPluginReference } from "./types/index.js";

/** A plugin named by its package or its module path, with options: every reference that is not a command. */
export type ModulePluginReference = Exclude<PluginReference, ProcessPluginReference>;
