import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { PluginReference } from "@qualis/schema";
import type { PluginFactoryContext, ProcessPluginDescriptor, QualisPlugin } from "@qualis/plugin-api";
import type { LoadPluginOptions } from "./load-plugin-options.js";
import { ModulePlugin } from "./module-plugin.js";
import { PluginError } from "./plugin-error.js";
import type { PluginHandle } from "./plugin-handle.js";
import { ProcessPlugin } from "./process-plugin.js";
import { UntrustedPluginError } from "./untrusted-plugin-error.js";

/** Where the module of a plugin is looked up: the project and the directories the caller trusts. */
type ResolveOptions = Pick<LoadPluginOptions, "baseDir" | "resolveFrom" | "trustProject">;

/** Loads the plugins a configuration names, as modules or processes, and only from places that are trusted. */
export class PluginLoader {
  /** Where Qualis itself is installed: bare plugin specifiers always resolve from here as a last resort. */
  private static readonly OWN_DIR = path.dirname(fileURLToPath(import.meta.url));

  private static readonly TRUST_HINT =
    "it runs only when the project is trusted (qualis analyze --trust, or QUALIS_TRUST=1)";

  /** Loads a plugin from a configuration reference. */
  static async load(reference: PluginReference, options: LoadPluginOptions): Promise<PluginHandle> {
    if (typeof reference === "object" && "command" in reference) {
      if (!options.trustProject) {
        throw new UntrustedPluginError(
          `Plugin command "${reference.command}" is named by the project configuration: ${PluginLoader.TRUST_HINT}`,
        );
      }

      return PluginLoader.started(new ProcessPlugin(reference, options.baseDir, options.log));
    }

    const specifier = typeof reference === "string" ? reference : reference.module;
    const pluginOptions = typeof reference === "string" ? {} : (reference.options ?? {});
    const value = await PluginLoader.importPlugin(specifier, options);
    // A module may ask to be started as a separate process (plugins written in other languages).
    const descriptor = value as Partial<ProcessPluginDescriptor> | undefined;

    if (descriptor && typeof descriptor.command === "string" && !("analyzeFile" in descriptor)) {
      const reference = {
        command: descriptor.command,
        ...(descriptor.args && { args: descriptor.args }),
        ...(descriptor.env && { env: descriptor.env }),
        ...(descriptor.cwd && { cwd: descriptor.cwd }),
        options: pluginOptions,
      };

      return PluginLoader.started(new ProcessPlugin(reference, options.baseDir, options.log));
    }

    const plugin = value as QualisPlugin | undefined;

    if (!plugin || typeof plugin.analyzeFile !== "function") {
      throw new PluginError(`Module "${specifier}" does not export a Qualis plugin`);
    }

    return new ModulePlugin(plugin, pluginOptions, options.validateModuleResults ?? false);
  }

  /**
   * Whether loading `reference` needs the project to be trusted: a `command` plugin, a module named by a path, or a
   * package found only in the project (not in `resolveFrom` nor in Qualis's own installation).
   */
  static needsTrust(reference: PluginReference, options: Pick<LoadPluginOptions, "baseDir" | "resolveFrom">): boolean {
    if (typeof reference === "object" && "command" in reference) {
      return true;
    }

    try {
      PluginLoader.resolveModule(typeof reference === "string" ? reference : reference.module, options);

      return false;
    } catch (error) {
      return error instanceof UntrustedPluginError;
    }
  }

  /**
   * For an untrusted project: the file of the project's own copy of a plugin package that Qualis loads from its
   * installation instead (e.g. a `node_modules/@qualis/plugin-typescript` committed to the repository), relative to
   * the project; null when the project has no other copy inside it.
   */
  static shadowedInProject(
    reference: PluginReference,
    options: Pick<LoadPluginOptions, "baseDir" | "resolveFrom">,
  ): string | null {
    if (typeof reference === "object" && "command" in reference) {
      return null;
    }

    const specifier = typeof reference === "string" ? reference : reference.module;

    if (specifier.startsWith(".") || path.isAbsolute(specifier)) {
      return null;
    }

    let used: string;
    let own: string;

    try {
      used = realpathSync(PluginLoader.resolveModule(specifier, options));
      own = realpathSync(createRequire(path.join(options.baseDir, "noop.js")).resolve(specifier));
    } catch {
      return null;
    }

    if (own === used) {
      return null;
    }

    const rel = path.relative(realpathSync(options.baseDir), own);

    return rel.startsWith("..") || path.isAbsolute(rel) ? null : rel.split(path.sep).join("/");
  }

  private static async started(plugin: ProcessPlugin): Promise<PluginHandle> {
    await plugin.start();

    return plugin;
  }

  /** The plugin a module exports: its default export, called with the factory context when it is a function. */
  private static async importPlugin(specifier: string, options: LoadPluginOptions): Promise<unknown> {
    const resolved = PluginLoader.resolveModule(specifier, options);
    let exported: unknown;

    try {
      const mod = (await import(pathToFileURL(resolved).href)) as { default?: unknown };

      exported = mod.default ?? mod;
    } catch (error) {
      throw new PluginError(`Cannot load plugin "${specifier}": ${(error as Error).message}`);
    }

    const context: PluginFactoryContext = { trustProject: options.trustProject ?? false };

    return typeof exported === "function"
      ? (exported as (context: PluginFactoryContext) => unknown)(context)
      : exported;
  }

  /** The file of a module a configuration names; null when there is none, or the project must be trusted to load it. */
  static moduleFile(specifier: string, options: ResolveOptions): string | null {
    try {
      return PluginLoader.resolveModule(specifier, options);
    } catch {
      return null;
    }
  }

  private static resolveModule(specifier: string, options: ResolveOptions): string {
    if (specifier.startsWith(".") || path.isAbsolute(specifier)) {
      if (!options.trustProject) {
        throw new UntrustedPluginError(
          `Plugin module "${specifier}" is named by the project configuration: ${PluginLoader.TRUST_HINT}`,
        );
      }

      return path.resolve(options.baseDir, specifier);
    }

    // Qualis's own installation (and the directories the caller trusts) come first, so that a package placed in
    // the analysed project's node_modules cannot take the place of a bundled plugin. The project itself is searched
    // only when it is trusted.
    const trusted = [...(options.resolveFrom ?? []), PluginLoader.OWN_DIR];
    const searchPaths = options.trustProject ? [options.baseDir, ...trusted] : trusted;

    for (const dir of searchPaths) {
      const found = PluginLoader.resolveFrom(dir, specifier);

      if (found !== null) {
        return found;
      }
    }

    if (!options.trustProject && PluginLoader.resolveFrom(options.baseDir, specifier) !== null) {
      throw new UntrustedPluginError(
        `Plugin package "${specifier}" is installed only in the analysed project: ${PluginLoader.TRUST_HINT}`,
      );
    }

    throw new PluginError(`Cannot find plugin module "${specifier}" (searched ${searchPaths.join(", ")})`);
  }

  /** The file a bare specifier resolves to from a directory; null when it does not resolve there. */
  private static resolveFrom(dir: string, specifier: string): string | null {
    try {
      return createRequire(path.join(dir, "noop.js")).resolve(specifier);
    } catch {
      return null;
    }
  }
}
