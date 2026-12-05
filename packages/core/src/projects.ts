import { existsSync, readdirSync, statSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import fg from "fast-glob";
import { SOLUTION_SCHEMA_VERSION, type QualisConfig, type SolutionIndex } from "@qualis/schema";
import { CONFIG_FILE_NAMES, isSolutionConfig, manifestName, matchesProjects, normalizePattern } from "./config.js";
import { assertInsideProject, compareStrings, toPosix } from "./paths.js";
import { SKIPPED, TEST_DATA, MARKER_ORDER, readJson, workspacePatterns, matchFolders, isTestProject, markerFiles } from "./project-markers.js";
import type { ProjectMarker } from "./project-markers.js";

export { parsePnpmWorkspace, workspacePatterns } from "./project-markers.js";
export type { ProjectMarker } from "./project-markers.js";

export interface ProjectCandidate {
  /** Folder relative to the root, forward slashes. */
  path: string;
  /** Package name, .csproj name, or folder name. */
  name: string;
  /** What makes the folder a project, strongest first. */
  markers: ProjectMarker[];
  /** The file that names it (package.json, the .csproj), relative to the root; null for a configuration alone. */
  file: string | null;
  /** A .NET test project: listed but not selected by default (its reports belong to the projects it tests). */
  test: boolean;
}

export interface ProjectDetection {
  /** Every candidate, sorted by path. */
  candidates: ProjectCandidate[];
  /** Workspace patterns of the root (`pnpm-workspace.yaml`, `workspaces` in package.json); null without any. */
  workspaces: string[] | null;
  /** Default solution name: the root's .sln/.slnx, otherwise the root package.json name, otherwise the folder name. */
  defaultName: string;
}

/**
 * Finds the projects a folder contains (design/cli-parity.md, 7.2). Cheap: reads manifests only, before any plugin
 * runs. The root itself is never a candidate, and a candidate inside another candidate is part of it.
 */
export async function detectProjects(
  rootDir: string,
  options: { maxDepth?: number; respectGitignore?: boolean } = {},
): Promise<ProjectDetection> {
  const root = path.resolve(rootDir);
  const maxDepth = options.maxDepth ?? 4;
  const found = new Map<string, ProjectCandidate>();
  const add = (dir: string, marker: ProjectMarker, name: string | undefined, file: string | null, test = false) => {
    const existing = found.get(dir);

    if (existing) {
      if (!existing.markers.includes(marker)) {
        existing.markers.push(marker);
      }

      if (file && (!existing.file || marker === "csproj")) {
        existing.file = file;

        if (name) {
          existing.name = name;
        }
      }

      existing.test ||= test;

      return;
    }

    found.set(dir, { path: dir, name: name ?? path.posix.basename(dir), markers: [marker], file, test });
  };

  const workspaces = workspacePatterns(root);

  if (workspaces) {
    for (const dir of await matchFolders(root, workspaces)) {
      const pkg = readJson(path.join(root, dir, "package.json"));

      if (!pkg) {
        continue;
      }

      add(dir, "workspace", typeof pkg["name"] === "string" ? pkg["name"] : undefined, `${dir}/package.json`);
    }
  }

  for (const file of await markerFiles(root, maxDepth, options.respectGitignore ?? true)) {
    const dir = path.posix.dirname(file);
    const name = path.posix.basename(file);
    const csproj = name.toLowerCase().endsWith(".csproj");

    // Package manifests below test folders are fixtures; .NET test projects often live in tests/ and are listed.
    if (!csproj && dir.split("/").some((p) => TEST_DATA.has(p.toLowerCase()))) {
      continue;
    }

    if (csproj) {
      const projectName = name.slice(0, -".csproj".length);

      add(dir, "csproj", projectName, file, isTestProject(path.join(root, file), projectName));
    } else if (name === "package.json") {
      if (workspaces) {
        // the workspace declarations define the JavaScript projects exactly
        continue;
      }

      const pkg = readJson(path.join(root, file));

      if (typeof pkg?.["name"] === "string" && pkg["name"].trim()) {
        add(dir, "package.json", pkg["name"].trim(), file);
      }
    } else {
      add(dir, "qualis", manifestName(path.join(root, dir)), null);
    }
  }

  // Sub-folders analysed on their own: their `.qualis/` is usually git-ignored, so it is looked for on disk.
  const analysed = await fg(["**/.qualis"], { cwd: root, onlyDirectories: true, dot: true, deep: maxDepth, followSymbolicLinks: false, ignore: [...[...SKIPPED].map((d) => `**/${d}/**`), "**/.git/**"] });

  for (const q of analysed) {
    const dir = path.posix.dirname(q);

    if (dir === "." || dir.split("/").some((p) => p.startsWith(".") || SKIPPED.has(p) || TEST_DATA.has(p.toLowerCase()))) {
      continue;
    }

    if (!existsSync(path.join(root, q, "report.json"))) {
      continue;
    }

    add(dir, "qualis", manifestName(path.join(root, dir)), null);
  }

  const sorted = [...found.values()].sort((a, b) => compareStrings(a.path, b.path));
  const candidates = sorted.filter((c) => !sorted.some((o) => o !== c && c.path.startsWith(`${o.path}/`)));

  for (const c of candidates) {
    c.markers.sort((a, b) => MARKER_ORDER.indexOf(a) - MARKER_ORDER.indexOf(b));
  }

  const rootName = readJson(path.join(root, "package.json"))?.["name"];
  let defaultName = typeof rootName === "string" && rootName.trim() ? rootName.trim() : path.basename(root);

  try {
    const sln = readdirSync(root).filter((f) => /\.slnx?$/i.test(f)).sort(compareStrings)[0];

    if (sln) {
      defaultName = sln.replace(/\.slnx?$/i, "");
    }
  } catch {
    // unreadable root
  }

  return { candidates, workspaces, defaultName };
}

/** Candidates selected by default: every project but the .NET test projects. */
export const defaultMembers = (detection: ProjectDetection) => detection.candidates.filter((c) => !c.test);

/** True when Qualis must ask how to analyse the folder: at least two projects other than the root. */
export const hasSeveralProjects = (detection: ProjectDetection) => defaultMembers(detection).length >= 2;

export interface SolutionMember {
  /** Relative to the root, forward slashes. */
  path: string;
  absolutePath: string;
  /** From its manifest, or the folder name (the analysis may name it otherwise from its configuration). */
  name: string;
}

export type LayoutPlan =
  | { kind: "project"; source: LayoutSource }
  | { kind: "solution"; source: LayoutSource; name: string; patterns: string[] | null; members: SolutionMember[] }
  | { kind: "ask"; detection: ProjectDetection };

/** Where the decision comes from: the command line, the configuration, or no question needed. */
export type LayoutSource = "command line" | "configuration" | "single project";

export interface LayoutOverride {
  as?: "project" | "solution";
  /** Member folders or globs; implies `as: "solution"`. */
  projects?: string[];
}

/** The solution's members: the folders matched by `patterns` that are projects, or the detected projects. */
export async function resolveMembers(rootDir: string, patterns: string[] | null, detection?: ProjectDetection): Promise<SolutionMember[]> {
  const root = path.resolve(rootDir);
  let paths: string[];

  if (patterns && patterns.length > 0) {
    const detected = new Set((detection ?? (await detectProjects(root))).candidates.map((c) => c.path));
    const literal = new Set(patterns.filter((p) => !p.startsWith("!") && !fg.isDynamicPattern(normalizePattern(p))).map(normalizePattern));

    for (const p of literal) {
      const dir = path.join(root, p);

      if (!existsSync(dir) || !statSync(dir).isDirectory()) {
        throw new Error(`Solution project "${p}" is not a folder of ${toPosix(root)}`);
      }
    }

    // A glob selects the folders it matches that are projects; a folder named literally is a member in any case.
    paths = (await matchFolders(root, patterns)).filter(
      (p) => matchesProjects(p, patterns) && (literal.has(p) || detected.has(p) || manifestName(path.join(root, p)) !== undefined || CONFIG_FILE_NAMES.some((n) => existsSync(path.join(root, p, n)))),
    );
  } else {
    paths = defaultMembers(detection ?? (await detectProjects(root))).map((c) => c.path);
  }

  return paths.map((p) => ({ path: p, absolutePath: path.join(root, p), name: manifestName(path.join(root, p)) ?? path.posix.basename(p) }));
}

/**
 * Decides how `qualis analyze` handles a folder (design/cli-parity.md, 7.1-7.4): the command line wins, then the
 * root configuration (`layout`, `solution`); otherwise, when the folder contains several projects, the user must be
 * asked (`kind: "ask"`), and when it does not, it is one project.
 */
export async function planLayout(rootDir: string, config: QualisConfig, override: LayoutOverride = {}): Promise<LayoutPlan> {
  const root = path.resolve(rootDir);
  const fromCli = override.as !== undefined || override.projects !== undefined;

  if (override.as === "project" && override.projects) {
    throw new Error("--projects needs --as solution (or no --as)");
  }

  const asSolution = fromCli ? override.as === "solution" || override.projects !== undefined : isSolutionConfig(config);
  const source: LayoutSource = fromCli ? "command line" : "configuration";

  if (fromCli && !asSolution) {
    return { kind: "project", source };
  }

  if (!fromCli && config.layout === "project") {
    return { kind: "project", source };
  }

  if (asSolution) {
    const detection = await detectProjects(root);
    const patterns = override.projects ?? config.solution?.projects ?? null;
    const members = await resolveMembers(root, patterns, detection);

    if (members.length === 0) {
      throw new Error(patterns ? `No project matches ${patterns.join(", ")} in ${toPosix(root)}` : `No project found in ${toPosix(root)} to analyse as a solution`);
    }

    return { kind: "solution", source, name: config.solution?.name ?? detection.defaultName, patterns, members };
  }

  const detection = await detectProjects(root);

  return hasSeveralProjects(detection) ? { kind: "ask", detection } : { kind: "project", source: "single project" };
}

/** Patterns to save for a chosen set of members: the workspace patterns when they select exactly those, else the folders. */
export function projectPatterns(detection: ProjectDetection, chosen: string[]): string[] {
  const all = defaultMembers(detection).map((c) => c.path);
  const sameSet = chosen.length === all.length && chosen.every((p) => all.includes(p));
  const onlyWorkspaces = detection.candidates.every((c) => c.markers.includes("workspace"));

  if (detection.workspaces && sameSet && onlyWorkspaces) {
    return detection.workspaces;
  }

  return [...chosen].sort(compareStrings);
}

/** Path of the solution index in the root's output folder. */
export const solutionIndexPath = (rootDir: string, outputDir = ".qualis") => path.join(path.resolve(rootDir, outputDir), "solution.json");

/** Reads `<output>/solution.json` of a folder; null when there is none (or it is not readable JSON). */
export function readSolutionIndex(rootDir: string, outputDir = ".qualis"): SolutionIndex | null {
  const data = readJson(solutionIndexPath(rootDir, outputDir));

  return data && Array.isArray(data["members"]) ? (data as unknown as SolutionIndex) : null;
}

/** Writes `<output>/solution.json` atomically; returns its path. */
export async function writeSolutionIndex(
  rootDir: string,
  outputDir: string,
  solution: { name: string; members: Array<{ path: string; key: string; name: string; report?: string }> },
  options: { confine?: boolean } = {},
): Promise<string> {
  const file = solutionIndexPath(rootDir, outputDir);

  if (options.confine) {
    await assertInsideProject(rootDir, path.dirname(file), "The output folder");
  }

  await mkdir(path.dirname(file), { recursive: true });
  const index: SolutionIndex = {
    schemaVersion: SOLUTION_SCHEMA_VERSION,
    name: solution.name,
    analyzedAt: new Date().toISOString(),
    members: solution.members.map((m) => ({ path: m.path, key: m.key, name: m.name, ...(m.report && { report: m.report }) })),
  };
  const temp = `${file}.${process.pid}.tmp`;

  await writeFile(temp, JSON.stringify(index, null, 2) + "\n");
  await rename(temp, file);

  return file;
}
