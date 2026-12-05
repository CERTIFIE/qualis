import { existsSync } from "node:fs";
import path from "node:path";
import type { QualisConfig } from "@qualis/schema";
import { ALL_SOURCES, DEFAULT_SKIPPED_MANIFEST_PATHS, defaultCacheDir } from "./dependencies/index.js";
import { ConfigError } from "./config-model.js";
import type { ResolvedConfig } from "./config-model.js";
import { DEFAULT_PLUGINS, BUILT_IN_EXCLUDES, DEFAULT_TEST_SOURCES, DEFAULT_COVERAGE_EXCLUDES, DEFAULT_QUALITY_GATE } from "./config-defaults.js";
import { findConfigFile, readConfigFile } from "./config-files.js";
import { mergeConfig, manifestName, findParentConfig } from "./config-inheritance.js";
import type { ParentConfig } from "./config-inheritance.js";

export { isSolutionConfig, mergeConfig, manifestName, matchesProjects, normalizePattern, findParentConfig } from "./config-inheritance.js";
export type { ParentConfig } from "./config-inheritance.js";
export { findConfigFile, readConfigFile } from "./config-files.js";
export { CONFIG_FILE_NAMES, DEFAULT_PLUGINS, PROJECT_BUILDING_PLUGINS, projectBuilds, BUILT_IN_EXCLUDES, DEFAULT_TEST_SOURCES, DEFAULT_COVERAGE_EXCLUDES, DEFAULT_QUALITY_GATE } from "./config-defaults.js";
export { ConfigError } from "./config-model.js";
export type { ResolvedConfig } from "./config-model.js";

function sanitizeKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "project";
}

/** Merges a configuration with the defaults. `defaults.name` replaces the folder name as default project name. */
export function resolveConfig(
  baseDir: string,
  config: QualisConfig,
  configFile: string | null,
  defaults: { name?: string; inheritedFrom?: string | null } = {},
): ResolvedConfig {
  const absoluteBase = path.resolve(baseDir);
  const folderName = defaults.name ?? path.basename(absoluteBase);
  const thresholds = config.ratings?.maintainabilityThresholds ?? [5, 10, 20, 50];

  for (let i = 1; i < thresholds.length; i++) {
    if (thresholds[i]! < thresholds[i - 1]!) {
      throw new ConfigError("ratings.maintainabilityThresholds must be in ascending order");
    }
  }

  return {
    baseDir: absoluteBase,
    configFile,
    inheritedFrom: defaults.inheritedFrom ?? null,
    project: {
      key: config.project?.key ?? sanitizeKey(config.project?.name ?? folderName),
      name: config.project?.name ?? folderName,
    },
    include: config.include ?? ["**/*"],
    exclude: [...BUILT_IN_EXCLUDES, ...(config.exclude ?? [])],
    respectGitignore: config.respectGitignore ?? true,
    plugins: config.plugins ?? DEFAULT_PLUGINS,
    rules: config.rules ?? {},
    coverageReports: config.coverage?.reports ?? [],
    coverageMissingFiles: config.coverage?.missingFiles ?? "uncovered",
    coverageExclude: config.coverage?.exclude ?? DEFAULT_COVERAGE_EXCLUDES,
    testCommands: typeof config.tests?.run === "string" ? [config.tests.run] : (config.tests?.run ?? []),
    testReports: config.tests?.reports ?? [],
    testSources: config.tests?.sources ?? DEFAULT_TEST_SOURCES,
    externalIssues: {
      reports: config.externalIssues?.reports ?? [],
      types: config.externalIssues?.types ?? {},
      effortMinutes: config.externalIssues?.effortMinutes ?? 5,
      dotnetErrorLogs: config.externalIssues?.dotnetErrorLogs ?? true,
    },
    duplication: {
      enabled: config.duplication?.enabled ?? true,
      minTokens: config.duplication?.minTokens ?? 100,
      minLines: config.duplication?.minLines ?? 10,
      exclude: config.duplication?.exclude ?? [],
    },
    dependencies: {
      enabled: config.dependencies?.enabled ?? true,
      sources: config.dependencies?.sources ?? ALL_SOURCES,
      offline: config.dependencies?.offline ?? false,
      cacheDir: config.dependencies?.cacheDir === null ? null : config.dependencies?.cacheDir ? path.resolve(absoluteBase, config.dependencies.cacheDir) : defaultCacheDir(),
      cacheHours: config.dependencies?.cacheHours ?? 24,
      timeoutSeconds: config.dependencies?.timeoutSeconds ?? 120,
      exclude: config.dependencies?.exclude ?? [],
      ignore: config.dependencies?.ignore ?? [],
      privatePackages: config.dependencies?.privatePackages ?? "skip",
      skipPaths: config.dependencies?.skipPaths ?? DEFAULT_SKIPPED_MANIFEST_PATHS,
    },
    newCodeReference: config.newCode?.reference === undefined ? "auto" : config.newCode.reference,
    qualityGate: {
      name: config.qualityGate?.name ?? (config.qualityGate?.conditions ? "Custom" : DEFAULT_QUALITY_GATE.name),
      conditions: config.qualityGate?.conditions ?? DEFAULT_QUALITY_GATE.conditions,
      ...(config.qualityGate?.onNoData && { onNoData: config.qualityGate.onNoData }),
    },
    ratings: {
      developmentCostMinutesPerLine: config.ratings?.developmentCostMinutesPerLine ?? 30,
      maintainabilityThresholds: thresholds as [number, number, number, number],
    },
    output: {
      dir: config.output?.dir ?? ".qualis",
      formats: config.output?.formats ?? ["json"],
      includeSources: config.output?.includeSources ?? false,
      history: config.output?.history ?? 20,
    },
  };
}

export interface LoadConfigOptions {
  /**
   * The solution root's configuration this project inherits as a member. `undefined` (default): looked up in the
   * parent folders, so a member analysed on its own gets the same settings as in the solution; `null`: none.
   */
  parent?: ParentConfig | null;
}

/** Loads the configuration of a project (explicit file, discovered file, or defaults). */
export function loadConfig(baseDir: string, explicitFile?: string, options: LoadConfigOptions = {}): ResolvedConfig {
  const file = explicitFile ? path.resolve(explicitFile) : findConfigFile(baseDir);

  if (explicitFile && !existsSync(file!)) {
    throw new ConfigError(`Configuration file not found: ${explicitFile}`);
  }

  const own = file ? readConfigFile(file) : {};
  const parent = options.parent === undefined ? (own.extends === false ? null : findParentConfig(baseDir)) : options.parent;

  if (!parent) {
    return resolveConfig(baseDir, own, file);
  }

  const name = manifestName(baseDir);

  return resolveConfig(baseDir, mergeConfig(parent, own), file, { ...(name && { name }), inheritedFrom: parent.file });
}
