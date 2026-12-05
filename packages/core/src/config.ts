import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import fg from "fast-glob";
import picomatch from "picomatch";
import type { GateCondition, IssueType, NoDataPolicy, PluginReference, QualisConfig, RuleSetting } from "@qualis/schema";
import { ALL_SOURCES, DEFAULT_SKIPPED_MANIFEST_PATHS, defaultCacheDir, type DependencyOptions } from "./dependencies/index.js";
import { validate } from "./validation.js";

export const CONFIG_FILE_NAMES = ["qualis.config.json", ".qualis.json"] as const;

export const DEFAULT_PLUGINS: PluginReference[] = [
  "@qualis/plugin-typescript",
  "@qualis/plugin-csharp",
  "@qualis/plugin-eslint",
  "@qualis/plugin-roslyn",
];

/**
 * Bundled plugins that run code of the analysed project when it is trusted, because they load it with its own build
 * system: the plugin, the files that make it build, and what it does. Without trust they fall back to what they can
 * do without running anything (see PluginFactoryContext in @qualis/plugin-api).
 */
export const PROJECT_BUILDING_PLUGINS: ReadonlyArray<readonly [plugin: string, files: string[], what: string]> = [
  ["@qualis/plugin-roslyn", ["**/*.csproj", "**/*.sln", "**/*.slnx"], "dotnet restore and MSBuild load the projects, running their build files"],
];

/** The bundled plugins of `config` that would load the project with its build system, when it has such files. */
export function projectBuilds(config: Pick<ResolvedConfig, "baseDir" | "plugins">): string[] {
  const found: string[] = [];

  for (const [plugin, patterns, what] of PROJECT_BUILDING_PLUGINS) {
    if (!config.plugins.includes(plugin)) {
      continue;
    }

    const files = fg.sync(patterns, { cwd: config.baseDir, deep: 6, onlyFiles: true, ignore: ["**/node_modules/**", "**/bin/**", "**/obj/**", "**/.git/**"] });

    if (files.length > 0) {
      found.push(`${plugin}: ${what} (${files.length > 1 ? `${files[0]} and ${files.length - 1} more` : files[0]})`);
    }
  }

  return found;
}

/** Always excluded, in addition to `exclude` from the configuration. */
export const BUILT_IN_EXCLUDES = [
  "**/node_modules/**",
  "**/.git/**",
  "**/.qualis/**",
  "**/dist/**",
  "**/build/**",
  "**/out/**",
  "**/coverage/**",
  "**/bin/**",
  "**/obj/**",
  "**/*.min.js",
  "**/*.Designer.cs",
  "**/*.g.cs",
  "**/*.g.i.cs",
];

/**
 * Test code: test files, test folders and test projects, and their helpers.
 * Analysed and listed, but left out of the size, complexity, duplication and
 * coverage measures; rules apply to it according to their scope.
 */
export const DEFAULT_TEST_SOURCES = [
  "**/*.test.*",
  "**/*.spec.*",
  "**/__tests__/**",
  "**/__mocks__/**",
  "**/test/**",
  "**/tests/**",
  "**/*.Tests/**",
  "**/*.UnitTests/**",
  "**/*.IntegrationTests/**",
  "**/*Tests.cs",
];

/** Files not expected to appear in coverage reports, besides the test code: declarations and configuration files. */
export const DEFAULT_COVERAGE_EXCLUDES = ["**/*.d.ts", "**/*.config.{js,cjs,mjs,ts,cts,mts}"];

/**
 * Default quality gate. Conditions on new code focus the gate on what the
 * current change introduces; the overall conditions stop releases with
 * blocker issues, critical vulnerabilities (code or dependencies), failing
 * tests or files that could not be analysed.
 */
export const DEFAULT_QUALITY_GATE: { name: string; conditions: GateCondition[] } = {
  name: "Qualis default",
  conditions: [
    { metric: "reliabilityRating", scope: "new", operator: "gt", threshold: "A" },
    { metric: "securityRating", scope: "new", operator: "gt", threshold: "A" },
    { metric: "maintainabilityRating", scope: "new", operator: "gt", threshold: "A" },
    { metric: "coverage", scope: "new", operator: "lt", threshold: 80 },
    { metric: "duplicatedLinesDensity", scope: "new", operator: "gt", threshold: 3 },
    { metric: "blockerIssues", scope: "overall", operator: "gt", threshold: 0 },
    // A critical (D) or blocker (E) vulnerability anywhere, in the code or in a dependency, also on the default
    // branch where there is no new code: a known critical CVE must not pass the gate.
    { metric: "securityRating", scope: "overall", operator: "gt", threshold: "C" },
    { metric: "testFailures", scope: "overall", operator: "gt", threshold: 0 },
    // Files the analysis could not read are missing from every measure: the result is not the project's.
    { metric: "failedFiles", scope: "overall", operator: "gt", threshold: 0 },
  ],
};

export interface ResolvedConfig {
  baseDir: string;
  configFile: string | null;
  /** The solution root's configuration file this project inherits from (it is a solution member), if any. */
  inheritedFrom: string | null;
  project: { key: string; name: string };
  include: string[];
  exclude: string[];
  respectGitignore: boolean;
  plugins: PluginReference[];
  rules: Record<string, RuleSetting>;
  coverageReports: string[];
  coverageMissingFiles: "uncovered" | "ignore";
  coverageExclude: string[];
  /** Command lines run in the system shell before the analysis (`tests.run`). */
  testCommands: string[];
  testReports: string[];
  testSources: string[];
  externalIssues: { reports: string[]; types: Record<string, IssueType>; effortMinutes: number; dotnetErrorLogs: boolean };
  duplication: { enabled: boolean; minTokens: number; minLines: number; exclude: string[] };
  dependencies: DependencyOptions;
  newCodeReference: string | null;
  /** `onNoData` is undefined when the configuration does not set it: `warn`, or `fail` in CI (see AnalyzeOptions). */
  qualityGate: { name: string; conditions: GateCondition[]; onNoData?: NoDataPolicy };
  ratings: { developmentCostMinutesPerLine: number; maintainabilityThresholds: [number, number, number, number] };
  output: { dir: string; formats: ("json" | "sarif")[]; includeSources: boolean; history: number };
}

export class ConfigError extends Error {}

/** Finds the configuration file of a project, if any. */
export function findConfigFile(baseDir: string): string | null {
  for (const name of CONFIG_FILE_NAMES) {
    const candidate = path.join(baseDir, name);

    if (existsSync(candidate)) {
      return candidate;
    }
  }

  return null;
}

/** Reads and validates a configuration file. */
export function readConfigFile(file: string): QualisConfig {
  let data: unknown;

  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new ConfigError(`Cannot read ${file}: ${(error as Error).message}`);
  }

  const result = validate("config", data);

  if (!result.valid) {
    throw new ConfigError(`Invalid configuration ${file}:\n  ${result.errors.join("\n  ")}`);
  }

  return data as QualisConfig;
}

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

/** The configuration of a solution root, which its members inherit. */
export interface ParentConfig {
  /** Folder of the root (where its configuration file is, or would be). */
  dir: string;
  file: string | null;
  config: QualisConfig;
}

export interface LoadConfigOptions {
  /**
   * The solution root's configuration this project inherits as a member. `undefined` (default): looked up in the
   * parent folders, so a member analysed on its own gets the same settings as in the solution; `null`: none.
   */
  parent?: ParentConfig | null;
}

/** True when a configuration makes its folder a solution root. */
export function isSolutionConfig(config: QualisConfig): boolean {
  return config.layout === "solution" || (config.solution !== undefined && config.layout !== "project");
}

const SECTIONS_MERGED_PER_KEY = ["coverage", "tests", "externalIssues", "duplication", "dependencies", "newCode", "ratings", "output"] as const;
/** Settings of the root that a member never inherits: they describe the root folder itself. */
const NOT_INHERITED = new Set(["$schema", "project", "layout", "solution", "extends"]);

const isRelativeSpecifier = (s: string) => s.startsWith("./") || s.startsWith("../") || s === "." || s === "..";

/** Local plugin paths of the root's configuration, made absolute (they are relative to the root's folder). */
function absolutePlugins(plugins: PluginReference[], dir: string): PluginReference[] {
  return plugins.map((p) => {
    if (typeof p === "string") {
      return isRelativeSpecifier(p) ? path.resolve(dir, p) : p;
    }

    if ("module" in p) {
      return isRelativeSpecifier(p.module) ? { ...p, module: path.resolve(dir, p.module) } : p;
    }

    return { ...p, cwd: path.resolve(dir, p.cwd ?? ".") };
  });
}

/**
 * The configuration of a solution member: the root's, overridden by the member's own. `rules` are merged per rule
 * id; `qualityGate` is replaced as a whole; the other sections are merged per key; arrays are replaced, not
 * concatenated. `project`, `layout` and `solution` are not inherited, and `"extends": false` in the member's file
 * ignores the root entirely. Glob patterns (include, exclude, report globs, test sources) are matched inside the
 * member, whichever file they come from; local plugin paths of the root stay relative to the root's folder.
 */
export function mergeConfig(parent: ParentConfig, own: QualisConfig): QualisConfig {
  if (own.extends === false) {
    return own;
  }

  const merged: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(parent.config)) {
    if (!NOT_INHERITED.has(key)) {
      merged[key] = value;
    }
  }

  if (parent.config.plugins) {
    merged["plugins"] = absolutePlugins(parent.config.plugins, parent.dir);
  }

  for (const [key, value] of Object.entries(own)) {
    if (key === "rules") {
      merged[key] = { ...parent.config.rules, ...own.rules };
    } else if ((SECTIONS_MERGED_PER_KEY as readonly string[]).includes(key) && value && typeof value === "object") {
      merged[key] = { ...(parent.config[key as (typeof SECTIONS_MERGED_PER_KEY)[number]] as object | undefined), ...value };
    } else {
      merged[key] = value;
    }
  }

  return merged as QualisConfig;
}

/** Default name of a project folder from its manifest: the `package.json` name, or the only `.csproj`. */
export function manifestName(dir: string): string | undefined {
  try {
    const name = (JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8")) as { name?: unknown }).name;

    if (typeof name === "string" && name.trim()) {
      return name.trim();
    }
  } catch {
    // no package.json, or not JSON
  }

  try {
    const projects = readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".csproj"));

    if (projects.length === 1) {
      return projects[0]!.slice(0, -".csproj".length);
    }
  } catch {
    // unreadable folder
  }

  return undefined;
}

/** True when `relative` (forward slashes, relative to the root) is selected by a solution's `projects` patterns. */
export function matchesProjects(relative: string, patterns: string[]): boolean {
  const include = patterns.filter((p) => !p.startsWith("!")).map(normalizePattern);
  const exclude = patterns.filter((p) => p.startsWith("!")).map((p) => normalizePattern(p.slice(1)));

  if (include.length === 0) {
    return false;
  }

  return picomatch(include, { dot: false })(relative) && !(exclude.length > 0 && picomatch(exclude)(relative));
}

/** Pattern with forward slashes, without a leading `./` or a trailing slash. */
export function normalizePattern(pattern: string): string {
  return pattern.trim().replace(/\\/g, "/").replace(/^\.\/+/, "").replace(/\/+$/, "");
}

const hasMarker = (dir: string) =>
  manifestName(dir) !== undefined || CONFIG_FILE_NAMES.some((n) => existsSync(path.join(dir, n)));

/**
 * The configuration of the solution `baseDir` belongs to, if any: the nearest configuration file in the parent
 * folders (up to the git work tree's root) when it declares a solution that lists `baseDir`.
 */
export function findParentConfig(baseDir: string): ParentConfig | null {
  const start = path.resolve(baseDir);
  let dir = start;

  for (let level = 0; level < 8; level++) {
    if (existsSync(path.join(dir, ".git"))) {
      // a work tree's root is not inside a solution
      return null;
    }

    const up = path.dirname(dir);

    if (up === dir) {
      return null;
    }

    dir = up;
    const file = findConfigFile(dir);

    if (!file) {
      continue;
    }

    const config = readConfigFile(file);

    if (!isSolutionConfig(config)) {
      return null;
    }

    const relative = path.relative(dir, start).split(path.sep).join("/");
    const patterns = config.solution?.projects;
    const member = patterns ? matchesProjects(relative, patterns) : hasMarker(start);

    return member ? { dir, file, config } : null;
  }

  return null;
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
