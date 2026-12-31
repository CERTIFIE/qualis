import { PluginError } from "./plugin-error.js";

/** Raised when a plugin would run code that comes from the analysed project, which is not trusted. */
export class UntrustedPluginError extends PluginError {}
