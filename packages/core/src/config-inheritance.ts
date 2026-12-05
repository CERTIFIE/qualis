// Configuration inherited from the solution root: finding the parent configuration and merging it.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import picomatch from "picomatch";
import type { PluginReference, QualisConfig } from "@qualis/schema";
import { CONFIG_FILE_NAMES } from "./config-defaults.js";
import { findConfigFile, readConfigFile } from "./config-files.js";

/** The configuration of a solution root, which its members inherit. */
export interface ParentConfig {
  /** Folder of the root (where its configuration file is, or would be). */
  dir: string;
  file: string | null;
  config: QualisConfig;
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
