// Marker files of a project (package.json, .csproj, ...) and the folders of a workspace.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import fg from "fast-glob";
import { CONFIG_FILE_NAMES, normalizePattern } from "./config.js";
import { isGitWorkTree, listGitFiles } from "./git.js";
import { compareStrings } from "./paths.js";

// One folder, several projects (design/cli-parity.md, section 7): detection of the projects a folder contains, and
// the choice between analysing it as one project or as a solution (one report per project).

export type ProjectMarker = "workspace" | "package.json" | "csproj" | "qualis";

/** Folders never searched: hidden folders, dependencies and build output (as the UI's discovery). */
export const SKIPPED = new Set(["node_modules", "bin", "obj", "dist", "build", "target", "vendor", "out", "coverage"]);

/** Folders whose package manifests are test data, not projects. */
export const TEST_DATA = new Set(["test", "tests", "__tests__", "fixtures", "__fixtures__", "testdata", "test-fixtures"]);

const MARKER_FILES = new Set(["package.json", ...CONFIG_FILE_NAMES]);

const TEST_PROJECT_NAME = /[._-](unit|integration|functional|e2e|acceptance)?tests?$/i;

export const MARKER_ORDER: ProjectMarker[] = ["qualis", "workspace", "csproj", "package.json"];

export const readJson = (file: string): Record<string, unknown> | null => {
  try {
    const data = JSON.parse(readFileSync(file, "utf8")) as unknown;

    return data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/** `packages:` of a pnpm-workspace.yaml (the list form, which is what pnpm documents). */
export function parsePnpmWorkspace(yaml: string): string[] {
  const out: string[] = [];
  let inPackages = false;

  for (const raw of yaml.split(/\r?\n/)) {
    const line = raw.replace(/\s+#.*$/, "");

    if (/^packages\s*:/.test(line)) {
      inPackages = true;
      const inline = /^packages\s*:\s*\[(.*)\]\s*$/.exec(line);

      if (inline) {
        out.push(...inline[1]!.split(",").map((s) => s.trim().replace(/^['"]|['"]$/g, "")).filter(Boolean));
        inPackages = false;
      }

      continue;
    }

    if (!inPackages) {
      continue;
    }

    const item = /^\s+-\s*(.+?)\s*$/.exec(line);

    if (item) {
      out.push(item[1]!.replace(/^['"]|['"]$/g, ""));
    } else if (/^\S/.test(line)) {
      inPackages = false;
    }
  }

  return out;
}

/** Workspace patterns declared by the root, or null. */
export function workspacePatterns(rootDir: string): string[] | null {
  const patterns: string[] = [];
  const pkg = readJson(path.join(rootDir, "package.json"));
  const ws = pkg?.["workspaces"];
  const list = Array.isArray(ws) ? ws : ws && typeof ws === "object" ? (ws as { packages?: unknown }).packages : undefined;

  if (Array.isArray(list)) {
    patterns.push(...list.filter((p): p is string => typeof p === "string"));
  }

  const pnpm = path.join(rootDir, "pnpm-workspace.yaml");

  if (existsSync(pnpm)) {
    patterns.push(...parsePnpmWorkspace(readFileSync(pnpm, "utf8")));
  }

  return patterns.length > 0 ? [...new Set(patterns)] : null;
}

const IGNORE = [...[...SKIPPED].map((d) => `**/${d}/**`), "**/.*/**"];

/** Folders below the root matched by glob patterns (`!` excludes), relative, sorted. */
export async function matchFolders(rootDir: string, patterns: string[]): Promise<string[]> {
  const include = patterns.filter((p) => !p.startsWith("!")).map(normalizePattern).filter((p) => p && p !== ".");
  const exclude = patterns.filter((p) => p.startsWith("!")).map((p) => normalizePattern(p.slice(1)));

  if (include.length === 0) {
    return [];
  }

  const found = await fg(include, { cwd: rootDir, onlyDirectories: true, dot: false, followSymbolicLinks: false, ignore: [...IGNORE, ...exclude] });

  return [...new Set(found.map((f) => normalizePattern(f)))].sort(compareStrings);
}

export function isTestProject(csproj: string, name: string): boolean {
  if (TEST_PROJECT_NAME.test(name)) {
    return true;
  }

  try {
    return /<IsTestProject>\s*true\s*<\/IsTestProject>/i.test(readFileSync(csproj, "utf8"));
  } catch {
    return false;
  }
}

/** Marker files below the root: git-ignored files, hidden, dependency and build folders skipped; `maxDepth` folder levels. */
export async function markerFiles(rootDir: string, maxDepth: number, respectGitignore: boolean): Promise<string[]> {
  let files: string[];

  if (respectGitignore && (await isGitWorkTree(rootDir))) {
    files = (await listGitFiles(rootDir)).map((f) => f.split(path.sep).join("/"));
  } else {
    files = await fg(["**/package.json", "**/*.csproj", "**/qualis.config.json", "**/.qualis.json"], {
      cwd: rootDir,
      dot: true,
      deep: maxDepth + 1,
      followSymbolicLinks: false,
      ignore: IGNORE,
    });
  }

  return files.filter((f) => {
    const parts = f.split("/");
    const name = parts.pop()!;

    if (parts.length === 0 || parts.length > maxDepth) {
      return false;
    }

    if (parts.some((p) => p.startsWith(".") || SKIPPED.has(p))) {
      return false;
    }

    return MARKER_FILES.has(name) || name.toLowerCase().endsWith(".csproj");
  });
}
