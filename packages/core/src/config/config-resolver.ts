import { existsSync } from "node:fs";
import path from "node:path";
import type { QualisConfig } from "@qualis/schema";
import { DependencyChecker, ManifestScanner, type DependencyOptions } from "../dependencies/index.js";
import { Strings } from "../strings.js";
import { ConfigDefaults } from "./config-defaults.js";
import { ConfigError } from "./config-error.js";
import { ConfigFiles } from "./config-files.js";
import type { LoadConfigOptions } from "./load-config-options.js";
import type { ResolvedConfig } from "./resolved-config.js";
import { SolutionConfig } from "./solution-config.js";

/** The configuration of a project: its file, the solution it inherits from, and the defaults. */
export class ConfigResolver {
  /** Loads the configuration of a project (explicit file, discovered file, or defaults). */
  static load(baseDir: string, explicitFile?: string, options: LoadConfigOptions = {}): ResolvedConfig {
    const file = explicitFile ? path.resolve(explicitFile) : ConfigFiles.find(baseDir);

    if (explicitFile && (file === null || !existsSync(file))) {
      throw new ConfigError(`Configuration file not found: ${explicitFile}`);
    }

    const own = file ? ConfigFiles.read(file) : {};
    const parent = ConfigResolver.parentOf(baseDir, own, options);

    if (!parent) {
      return ConfigResolver.resolve(baseDir, own, file);
    }

    const name = SolutionConfig.manifestName(baseDir);

    return ConfigResolver.resolve(baseDir, SolutionConfig.merge(parent, own), file, {
      ...(name && { name }),
      inheritedFrom: parent.file,
    });
  }

  /** Merges a configuration with the defaults. `defaults.name` replaces the folder name as default project name. */
  static resolve(
    baseDir: string,
    config: QualisConfig,
    configFile: string | null,
    defaults: { name?: string; inheritedFrom?: string | null } = {},
  ): ResolvedConfig {
    const absoluteBase = path.resolve(baseDir);
    const folderName = defaults.name ?? path.basename(absoluteBase);
    const run = config.tests?.run;

    return {
      baseDir: absoluteBase,
      configFile,
      inheritedFrom: defaults.inheritedFrom ?? null,
      project: {
        key: config.project?.key ?? ConfigResolver.sanitizeKey(config.project?.name ?? folderName),
        name: config.project?.name ?? folderName,
        ...(config.project?.tags && { tags: config.project.tags }),
      },
      include: config.include ?? ["**/*"],
      exclude: [...ConfigDefaults.BUILT_IN_EXCLUDES, ...(config.exclude ?? [])],
      respectGitignore: config.respectGitignore ?? true,
      plugins: config.plugins ?? ConfigDefaults.PLUGINS,
      rules: config.rules ?? {},
      coverageReports: config.coverage?.reports ?? [],
      coverageMissingFiles: config.coverage?.missingFiles ?? "uncovered",
      coverageExclude: config.coverage?.exclude ?? ConfigDefaults.COVERAGE_EXCLUDES,
      testCommands: typeof run === "string" ? [run] : (run ?? []),
      testTimeoutMinutes: config.tests?.timeoutMinutes ?? 60,
      testReports: config.tests?.reports ?? [],
      testSources: config.tests?.sources ?? ConfigDefaults.TEST_SOURCES,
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
      dependencies: ConfigResolver.dependencies(config, absoluteBase),
      newCodeReference: config.newCode?.reference === undefined ? "auto" : config.newCode.reference,
      qualityGate: ConfigResolver.qualityGate(config),
      ratings: {
        developmentCostMinutesPerLine: config.ratings?.developmentCostMinutesPerLine ?? 30,
        maintainabilityThresholds: ConfigResolver.thresholds(config),
      },
      output: {
        dir: config.output?.dir ?? ".qualis",
        formats: config.output?.formats ?? ["json"],
        includeSources: config.output?.includeSources ?? false,
        history: config.output?.history ?? 20,
      },
    };
  }

  /** The solution root's configuration: the one given, none with `"extends": false`, else looked up. */
  private static parentOf(baseDir: string, own: QualisConfig, options: LoadConfigOptions) {
    if (options.parent !== undefined) {
      return options.parent;
    }

    return own.extends === false ? null : SolutionConfig.findParent(baseDir);
  }

  private static sanitizeKey(name: string): string {
    return Strings.trimChar(name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-"), "-") || "project";
  }

  /** The maintainability thresholds, which must be in ascending order. */
  private static thresholds(config: QualisConfig): [number, number, number, number] {
    const thresholds = config.ratings?.maintainabilityThresholds ?? [5, 10, 20, 50];

    if (thresholds.some((t, i) => i > 0 && t < (thresholds[i - 1] ?? t))) {
      throw new ConfigError("ratings.maintainabilityThresholds must be in ascending order");
    }

    return thresholds as [number, number, number, number];
  }

  private static qualityGate(config: QualisConfig): ResolvedConfig["qualityGate"] {
    const gate = config.qualityGate;
    const name = gate?.conditions ? "Custom" : ConfigDefaults.QUALITY_GATE.name;

    return {
      name: gate?.name ?? name,
      conditions: gate?.conditions ?? ConfigDefaults.QUALITY_GATE.conditions,
      ...(gate?.onNoData && { onNoData: gate.onNoData }),
    };
  }

  private static dependencies(config: QualisConfig, baseDir: string): DependencyOptions {
    const d = config.dependencies;

    return {
      enabled: d?.enabled ?? true,
      sources: d?.sources ?? DependencyChecker.ALL_SOURCES,
      offline: d?.offline ?? false,
      cacheDir: ConfigResolver.cacheDir(d?.cacheDir, baseDir),
      cacheHours: d?.cacheHours ?? 24,
      timeoutSeconds: d?.timeoutSeconds ?? 120,
      exclude: d?.exclude ?? [],
      ignore: d?.ignore ?? [],
      privatePackages: d?.privatePackages ?? "skip",
      skipPaths: d?.skipPaths ?? ManifestScanner.DEFAULT_SKIPPED_PATHS,
    };
  }

  /** The advisory cache folder: none (null), the configured one inside the project, or the default one. */
  private static cacheDir(configured: string | null | undefined, baseDir: string): string | null {
    if (configured === null) {
      return null;
    }

    return configured ? path.resolve(baseDir, configured) : DependencyChecker.defaultCacheDir();
  }
}
