import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import picomatch from "picomatch";
import type { PluginReference, QualisConfig } from "@qualis/schema";
import { Strings } from "../strings.js";
import { ConfigDefaults } from "./config-defaults.js";
import { ConfigFiles } from "./config-files.js";
import type { ParentConfig } from "./parent-config.js";

/** The configuration of a solution root and of its members. */
export class SolutionConfig {
  private static readonly SECTIONS_MERGED_PER_KEY: readonly string[] = [
    "coverage",
    "tests",
    "externalIssues",
    "duplication",
    "dependencies",
    "newCode",
    "ratings",
    "output",
  ];

  /** Settings of the root that a member never inherits: they describe the root folder itself. */
  private static readonly NOT_INHERITED = new Set(["$schema", "project", "layout", "solution", "extends"]);

  /** True when a configuration makes its folder a solution root. */
  static isSolution(config: QualisConfig): boolean {
    return config.layout === "solution" || (config.solution !== undefined && config.layout !== "project");
  }

  /**
   * The configuration of a solution member: the root's, overridden by the member's own. `rules` are merged per rule
   * id; `qualityGate` is replaced as a whole; the other sections are merged per key; arrays are replaced, not
   * concatenated. `project`, `layout` and `solution` are not inherited, and `"extends": false` in the member's file
   * ignores the root entirely. Glob patterns (include, exclude, report globs, test sources) are matched inside the
   * member, whichever file they come from; local plugin paths of the root stay relative to the root's folder.
   */
  static merge(parent: ParentConfig, own: QualisConfig): QualisConfig {
    if (own.extends === false) {
      return own;
    }

    const merged: Record<string, unknown> = {};
    const root: Record<string, unknown> = { ...parent.config };

    for (const [key, value] of Object.entries(parent.config)) {
      if (!SolutionConfig.NOT_INHERITED.has(key)) {
        merged[key] = value;
      }
    }

    if (parent.config.plugins) {
      merged["plugins"] = SolutionConfig.absolutePlugins(parent.config.plugins, parent.dir);
    }

    for (const [key, value] of Object.entries(own)) {
      if (key === "rules") {
        merged[key] = { ...parent.config.rules, ...own.rules };
      } else if (SolutionConfig.SECTIONS_MERGED_PER_KEY.includes(key) && value && typeof value === "object") {
        merged[key] = { ...(root[key] as object | undefined), ...value };
      } else {
        merged[key] = value;
      }
    }

    return merged;
  }

  /** Default name of a project folder from its manifest: the `package.json` name, or the only `.csproj`. */
  static manifestName(dir: string): string | undefined {
    try {
      const name = (JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8")) as { name?: unknown }).name;

      if (typeof name === "string" && name.trim()) {
        return name.trim();
      }
    } catch {
      // No package.json, or not JSON.
    }

    try {
      const projects = readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".csproj"));
      const [only] = projects;

      return projects.length === 1 && only !== undefined ? only.slice(0, -".csproj".length) : undefined;
    } catch {
      // An unreadable folder.
      return undefined;
    }
  }

  /** True when `relative` (forward slashes, relative to the root) is selected by a solution's `projects` patterns. */
  static matchesProjects(relative: string, patterns: string[]): boolean {
    const include = patterns.filter((p) => !p.startsWith("!")).map((p) => SolutionConfig.normalizePattern(p));
    const exclude = patterns.filter((p) => p.startsWith("!")).map((p) => SolutionConfig.normalizePattern(p.slice(1)));

    if (include.length === 0) {
      return false;
    }

    return picomatch(include, { dot: false })(relative) && !(exclude.length > 0 && picomatch(exclude)(relative));
  }

  /** Pattern with forward slashes, without a leading `./` or a trailing slash. */
  static normalizePattern(pattern: string): string {
    return Strings.trimChar(
      pattern
        .trim()
        .replace(/\\/g, "/")
        .replace(/^\.\/+/, ""),
      "/",
      { start: false },
    );
  }

  /**
   * The configuration of the solution `baseDir` belongs to, if any: the nearest configuration file in the parent
   * folders (up to the git work tree's root) when it declares a solution that lists `baseDir`.
   */
  static findParent(baseDir: string): ParentConfig | null {
    const start = path.resolve(baseDir);
    let dir = start;

    for (let level = 0; level < 8; level++) {
      // A work tree's root is not inside a solution.
      if (existsSync(path.join(dir, ".git")) || path.dirname(dir) === dir) {
        return null;
      }

      dir = path.dirname(dir);

      const file = ConfigFiles.find(dir);

      if (file) {
        const config = ConfigFiles.read(file);
        const relative = path.relative(dir, start).split(path.sep).join("/");
        const patterns = config.solution?.projects;
        const member = patterns ? SolutionConfig.matchesProjects(relative, patterns) : SolutionConfig.hasMarker(start);

        return SolutionConfig.isSolution(config) && member ? { dir, file, config } : null;
      }
    }

    return null;
  }

  private static isRelativeSpecifier(s: string): boolean {
    return s.startsWith("./") || s.startsWith("../") || s === "." || s === "..";
  }

  /** Local plugin paths of the root's configuration, made absolute (they are relative to the root's folder). */
  private static absolutePlugins(plugins: PluginReference[], dir: string): PluginReference[] {
    return plugins.map((p) => {
      if (typeof p === "string") {
        return SolutionConfig.isRelativeSpecifier(p) ? path.resolve(dir, p) : p;
      }

      if ("module" in p) {
        return SolutionConfig.isRelativeSpecifier(p.module) ? { ...p, module: path.resolve(dir, p.module) } : p;
      }

      return { ...p, cwd: path.resolve(dir, p.cwd ?? ".") };
    });
  }

  private static hasMarker(dir: string): boolean {
    return (
      SolutionConfig.manifestName(dir) !== undefined ||
      ConfigDefaults.FILE_NAMES.some((n) => existsSync(path.join(dir, n)))
    );
  }
}
