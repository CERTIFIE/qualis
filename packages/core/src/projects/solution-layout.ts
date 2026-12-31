import { existsSync, statSync } from "node:fs";
import path from "node:path";
import fg from "fast-glob";
import type { QualisConfig } from "@qualis/schema";
import { ConfigDefaults } from "../config/config-defaults.js";
import { SolutionConfig } from "../config/solution-config.js";
import { PosixPaths } from "../posix-paths.js";
import { Strings } from "../strings.js";
import type { LayoutOverride } from "./layout-override.js";
import type { ProjectDetection } from "./project-detection.js";
import { ProjectDetector } from "./project-detector.js";
import { ProjectFolders } from "./project-folders.js";
import type { SolutionMember } from "./solution-member.js";

/** Where the decision comes from: the command line, the configuration, or no question needed. */
export type LayoutSource = "command line" | "configuration" | "single project";

/** How a folder is analysed: as one project, as a solution of members, or after asking. */
export type LayoutPlan =
  | { kind: "project"; source: LayoutSource }
  | { kind: "solution"; source: LayoutSource; name: string; patterns: string[] | null; members: SolutionMember[] }
  | { kind: "ask"; detection: ProjectDetection };

/** Whether a folder is analysed as one project or as a solution, and the members of a solution. */
export class SolutionLayout {
  /**
   * Decides how `qualis analyze` handles a folder (docs/content/several-projects.md): the command line wins, then the
   * root configuration (`layout`, `solution`); otherwise, when the folder contains several projects, the user must be
   * asked (`kind: "ask"`), and when it does not, it is one project.
   */
  static async plan(rootDir: string, config: QualisConfig, override: LayoutOverride = {}): Promise<LayoutPlan> {
    const root = path.resolve(rootDir);
    const fromCli = override.as !== undefined || override.projects !== undefined;

    if (override.as === "project" && override.projects) {
      throw new Error("--projects needs --as solution (or no --as)");
    }

    const asSolution = fromCli
      ? override.as === "solution" || override.projects !== undefined
      : SolutionConfig.isSolution(config);
    const source: LayoutSource = fromCli ? "command line" : "configuration";

    if ((fromCli && !asSolution) || (!fromCli && config.layout === "project")) {
      return { kind: "project", source };
    }

    const detection = await ProjectDetector.detect(root);

    if (!asSolution) {
      return ProjectDetector.hasSeveralProjects(detection)
        ? { kind: "ask", detection }
        : { kind: "project", source: "single project" };
    }

    const patterns = override.projects ?? config.solution?.projects ?? null;
    const members = await SolutionLayout.someMembers(root, patterns, detection);

    return { kind: "solution", source, name: config.solution?.name ?? detection.defaultName, patterns, members };
  }

  /** The solution's members: the folders matched by `patterns` that are projects, or the detected projects. */
  static async members(
    rootDir: string,
    patterns: string[] | null,
    detection?: ProjectDetection,
  ): Promise<SolutionMember[]> {
    const root = path.resolve(rootDir);
    const paths =
      patterns && patterns.length > 0
        ? await SolutionLayout.matchedMembers(root, patterns, detection)
        : ProjectDetector.defaultMembers(detection ?? (await ProjectDetector.detect(root))).map((c) => c.path);

    return paths.map((p) => ({
      path: p,
      absolutePath: path.join(root, p),
      name: SolutionConfig.manifestName(path.join(root, p)) ?? path.posix.basename(p),
    }));
  }

  /** The members of a solution to analyse: an error when there are none. */
  private static async someMembers(
    root: string,
    patterns: string[] | null,
    detection: ProjectDetection,
  ): Promise<SolutionMember[]> {
    const members = await SolutionLayout.members(root, patterns, detection);

    if (members.length === 0) {
      throw new Error(
        patterns
          ? `No project matches ${patterns.join(", ")} in ${PosixPaths.toPosix(root)}`
          : `No project found in ${PosixPaths.toPosix(root)} to analyse as a solution`,
      );
    }

    return members;
  }

  /** Patterns to save for a chosen set of members: the workspace patterns when they select exactly those, else the folders. */
  static projectPatterns(detection: ProjectDetection, chosen: string[]): string[] {
    const all = ProjectDetector.defaultMembers(detection).map((c) => c.path);
    const sameSet = chosen.length === all.length && chosen.every((p) => all.includes(p));
    const onlyWorkspaces = detection.candidates.every((c) => c.markers.includes("workspace"));

    if (detection.workspaces && sameSet && onlyWorkspaces) {
      return detection.workspaces;
    }

    return [...chosen].sort((a, b) => Strings.compare(a, b));
  }

  /** A glob selects the folders it matches that are projects; a folder named literally is a member in any case. */
  private static async matchedMembers(
    root: string,
    patterns: string[],
    detection: ProjectDetection | undefined,
  ): Promise<string[]> {
    const detected = new Set((detection ?? (await ProjectDetector.detect(root))).candidates.map((c) => c.path));
    const literal = new Set(
      patterns
        .filter((p) => !p.startsWith("!") && !fg.isDynamicPattern(SolutionConfig.normalizePattern(p)))
        .map((p) => SolutionConfig.normalizePattern(p)),
    );

    for (const p of literal) {
      const dir = path.join(root, p);

      if (!existsSync(dir) || !statSync(dir).isDirectory()) {
        throw new Error(`Solution project "${p}" is not a folder of ${PosixPaths.toPosix(root)}`);
      }
    }

    return (await ProjectFolders.matchFolders(root, patterns)).filter(
      (p) =>
        SolutionConfig.matchesProjects(p, patterns) &&
        (literal.has(p) ||
          detected.has(p) ||
          SolutionConfig.manifestName(path.join(root, p)) !== undefined ||
          ConfigDefaults.FILE_NAMES.some((n) => existsSync(path.join(root, p, n)))),
    );
  }
}
