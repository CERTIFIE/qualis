import { readFileSync } from "node:fs";
import path from "node:path";
import fg from "fast-glob";
import { ConfigDefaults } from "../config/config-defaults.js";
import { SolutionConfig } from "../config/solution-config.js";
import { GitRepository } from "../git/git-repository.js";
import { Strings } from "../strings.js";

/** The folders and files of a root that can make projects, without the folders that never do. */
export class ProjectFolders {
  /** Folders never searched: hidden folders, dependencies and build output (as the UI's discovery). */
  static readonly SKIPPED = new Set([
    "node_modules",
    "bin",
    "obj",
    "dist",
    "build",
    "target",
    "vendor",
    "out",
    "coverage",
  ]);

  /** Folders whose package manifests are test data, not projects. */
  static readonly TEST_DATA = new Set([
    "test",
    "tests",
    "__tests__",
    "fixtures",
    "__fixtures__",
    "testdata",
    "test-fixtures",
  ]);

  private static readonly MARKER_FILES = new Set<string>(["package.json", ...ConfigDefaults.FILE_NAMES]);
  private static readonly TEST_PROJECT_NAME = /[._-](unit|integration|functional|e2e|acceptance)?tests?$/i;
  private static readonly IGNORE = [...[...ProjectFolders.SKIPPED].map((d) => `**/${d}/**`), "**/.*/**"];

  /** A JSON object of a file; null when the file is missing or not an object. */
  static readJson(file: string): Record<string, unknown> | null {
    try {
      const data: unknown = JSON.parse(readFileSync(file, "utf8"));

      return data && typeof data === "object" ? (data as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }

  /** Folders below the root matched by glob patterns (`!` excludes), relative, sorted. */
  static async matchFolders(rootDir: string, patterns: string[]): Promise<string[]> {
    const include = patterns
      .filter((p) => !p.startsWith("!"))
      .map((p) => SolutionConfig.normalizePattern(p))
      .filter((p) => p && p !== ".");
    const exclude = patterns.filter((p) => p.startsWith("!")).map((p) => SolutionConfig.normalizePattern(p.slice(1)));

    if (include.length === 0) {
      return [];
    }

    const found = await fg(include, {
      cwd: rootDir,
      onlyDirectories: true,
      dot: false,
      followSymbolicLinks: false,
      ignore: [...ProjectFolders.IGNORE, ...exclude],
    });

    return [...new Set(found.map((f) => SolutionConfig.normalizePattern(f)))].sort((a, b) => Strings.compare(a, b));
  }

  /** A .NET test project: by its name, or by `<IsTestProject>true</IsTestProject>`. */
  static isTestProject(csproj: string, name: string): boolean {
    if (ProjectFolders.TEST_PROJECT_NAME.test(name)) {
      return true;
    }

    try {
      return /<IsTestProject>\s*true\s*<\/IsTestProject>/i.test(readFileSync(csproj, "utf8"));
    } catch {
      return false;
    }
  }

  /** Marker files below the root: git-ignored files, hidden, dependency and build folders skipped; `maxDepth` folder levels. */
  static async markerFiles(rootDir: string, maxDepth: number, respectGitignore: boolean): Promise<string[]> {
    const files =
      respectGitignore && (await GitRepository.isWorkTree(rootDir))
        ? (await GitRepository.listFiles(rootDir)).map((f) => f.split(path.sep).join("/"))
        : await fg(["**/package.json", "**/*.csproj", "**/qualis.config.json", "**/.qualis.json"], {
            cwd: rootDir,
            dot: true,
            deep: maxDepth + 1,
            followSymbolicLinks: false,
            ignore: ProjectFolders.IGNORE,
          });

    return files.filter((f) => {
      const parts = f.split("/");
      const name = parts.pop() ?? "";

      if (parts.length === 0 || parts.length > maxDepth) {
        return false;
      }

      if (parts.some((p) => p.startsWith(".") || ProjectFolders.SKIPPED.has(p))) {
        return false;
      }

      return ProjectFolders.MARKER_FILES.has(name) || name.toLowerCase().endsWith(".csproj");
    });
  }
}
