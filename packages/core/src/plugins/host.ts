import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { FileAnalysis, PluginManifest, PluginReference, RulePackAnalysis } from "@qualis/schema";
import {
  type AnalyzeFileRequest,
  type EnabledRule,
  type Logger,
  type PluginFile,
  type PluginFactoryContext,
  type ProcessPluginDescriptor,
  type QualisPlugin,
} from "@qualis/plugin-api";
import { checkFileAnalysis, checkManifest, kindOf, PluginError } from "./checks.js";
import { ProcessPlugin } from "./process.js";

export { checkFileAnalysis, checkManifest, kindOf, PluginError };

/** A loaded plugin, whatever its transport. */
export interface PluginHandle {
  readonly manifest: PluginManifest;
  readonly transport: "module" | "process";
  prepare(baseDir: string, files: PluginFile[], rules: EnabledRule[], log: Logger): Promise<void>;
  /** A file analysis for language plugins, issues only for rule packs. */
  analyzeFile(request: AnalyzeFileRequest): Promise<FileAnalysis | RulePackAnalysis>;
  dispose(): Promise<void>;
}

class ModulePlugin implements PluginHandle {
  readonly transport = "module" as const;
  readonly manifest: PluginManifest;

  constructor(
    private readonly plugin: QualisPlugin,
    private readonly options: Record<string, unknown>,
    private readonly validateResults: boolean,
  ) {
    this.manifest = checkManifest(
      {
        apiVersion: plugin.apiVersion,
        ...(plugin.kind !== undefined && { kind: plugin.kind }),
        id: plugin.id,
        name: plugin.name,
        version: plugin.version,
        ...(plugin.description !== undefined && { description: plugin.description }),
        ...(plugin.homepage !== undefined && { homepage: plugin.homepage }),
        languages: plugin.languages,
        rules: plugin.rules,
      },
      plugin.id,
    );
  }

  async prepare(baseDir: string, files: PluginFile[], rules: EnabledRule[], log: Logger): Promise<void> {
    await this.plugin.prepare?.({ baseDir, files, options: this.options, rules, log });
  }

  async analyzeFile(request: AnalyzeFileRequest): Promise<FileAnalysis | RulePackAnalysis> {
    const result = await this.plugin.analyzeFile(request);

    return this.validateResults ? checkFileAnalysis(result, this.manifest.id, request.file.path, kindOf(this.manifest)) : result;
  }

  async dispose(): Promise<void> {
    await this.plugin.dispose?.();
  }
}

export interface LoadPluginOptions {
  /** Project root; relative module paths and process `cwd` resolve against it. */
  baseDir: string;
  /** Trusted directories to resolve bare module specifiers from (e.g. the CLI's install dir), before Qualis's own. */
  resolveFrom?: string[];
  /**
   * Whether the analysed project may provide plugin code: modules named by a path, `command` plugins and
   * packages installed in the project. Default false: only bare specifiers resolved from `resolveFrom` or from
   * Qualis's own installation are loaded, anything else throws an UntrustedPluginError.
   */
  trustProject?: boolean;
  /** Validate every in-process plugin result against the schema (always done for process plugins). */
  validateModuleResults?: boolean;
  log: Logger;
}

/** Where Qualis itself is installed: bare plugin specifiers always resolve from here as a last resort. */
const OWN_DIR = path.dirname(fileURLToPath(import.meta.url));

/** Raised when a plugin would run code that comes from the analysed project, which is not trusted. */
export class UntrustedPluginError extends PluginError {}

const TRUST_HINT = "it runs only when the project is trusted (qualis analyze --trust, or QUALIS_TRUST=1)";

function resolveModule(specifier: string, options: LoadPluginOptions): string {
  if (specifier.startsWith(".") || path.isAbsolute(specifier)) {
    if (!options.trustProject) {
      throw new UntrustedPluginError(`Plugin module "${specifier}" is named by the project configuration: ${TRUST_HINT}`);
    }

    return path.resolve(options.baseDir, specifier);
  }

  // Qualis's own installation (and the directories the caller trusts) come first, so that a package placed in
  // the analysed project's node_modules cannot take the place of a bundled plugin. The project itself is searched
  // only when it is trusted.
  const trusted = [...(options.resolveFrom ?? []), OWN_DIR];
  const searchPaths = options.trustProject ? [options.baseDir, ...trusted] : trusted;

  for (const dir of searchPaths) {
    try {
      return createRequire(path.join(dir, "noop.js")).resolve(specifier);
    } catch {
      // next directory
    }
  }

  if (!options.trustProject) {
    try {
      createRequire(path.join(options.baseDir, "noop.js")).resolve(specifier);

      throw new UntrustedPluginError(`Plugin package "${specifier}" is installed only in the analysed project: ${TRUST_HINT}`);
    } catch (error) {
      if (error instanceof UntrustedPluginError) {
        throw error;
      }
    }
  }

  throw new PluginError(`Cannot find plugin module "${specifier}" (searched ${searchPaths.join(", ")})`);
}

/**
 * Whether loading `reference` needs the project to be trusted: a `command` plugin, a module named by a path, or a
 * package found only in the project (not in `resolveFrom` nor in Qualis's own installation).
 */
export function pluginNeedsTrust(reference: PluginReference, options: Pick<LoadPluginOptions, "baseDir" | "resolveFrom">): boolean {
  if (typeof reference === "object" && "command" in reference) {
    return true;
  }

  try {
    resolveModule(typeof reference === "string" ? reference : reference.module, { ...options, log: { log: () => undefined } });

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
export function shadowedInProject(reference: PluginReference, options: Pick<LoadPluginOptions, "baseDir" | "resolveFrom">): string | null {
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
    used = realpathSync(resolveModule(specifier, { ...options, log: { log: () => undefined } }));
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

/** Loads a plugin from a configuration reference. */
export async function loadPlugin(reference: PluginReference, options: LoadPluginOptions): Promise<PluginHandle> {
  if (typeof reference === "object" && "command" in reference) {
    if (!options.trustProject) {
      throw new UntrustedPluginError(`Plugin command "${reference.command}" is named by the project configuration: ${TRUST_HINT}`);
    }

    const plugin = new ProcessPlugin(reference, options.baseDir, options.log);

    await plugin.start();

    return plugin;
  }

  const specifier = typeof reference === "string" ? reference : reference.module;
  const pluginOptions = typeof reference === "string" ? {} : (reference.options ?? {});
  const resolved = resolveModule(specifier, options);
  let exported: unknown;

  try {
    const mod = (await import(pathToFileURL(resolved).href)) as { default?: unknown };

    exported = mod.default ?? mod;
  } catch (error) {
    throw new PluginError(`Cannot load plugin "${specifier}": ${(error as Error).message}`);
  }

  const context: PluginFactoryContext = { trustProject: options.trustProject ?? false };
  const value = typeof exported === "function" ? await (exported as (context: PluginFactoryContext) => unknown)(context) : exported;
  // A module may ask to be started as a separate process (plugins written in other languages).
  const descriptor = value as Partial<ProcessPluginDescriptor> | undefined;

  if (descriptor && typeof descriptor.command === "string" && !("analyzeFile" in descriptor)) {
    const plugin = new ProcessPlugin(
      {
        command: descriptor.command,
        ...(descriptor.args && { args: descriptor.args }),
        ...(descriptor.env && { env: descriptor.env }),
        ...(descriptor.cwd && { cwd: descriptor.cwd }),
        options: pluginOptions,
      },
      options.baseDir,
      options.log,
    );

    await plugin.start();

    return plugin;
  }

  const plugin = value as QualisPlugin;

  if (!plugin || typeof plugin.analyzeFile !== "function") {
    throw new PluginError(`Module "${specifier}" does not export a Qualis plugin`);
  }

  return new ModulePlugin(plugin, pluginOptions, options.validateModuleResults ?? false);
}
