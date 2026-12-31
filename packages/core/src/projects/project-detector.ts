import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import fg from "fast-glob";
import { SolutionConfig } from "../config/solution-config.js";
import { Strings } from "../strings.js";
import type { ProjectCandidate, ProjectMarker } from "./project-candidate.js";
import type { ProjectDetection } from "./project-detection.js";
import { ProjectFolders } from "./project-folders.js";
import { WorkspacePatterns } from "./workspace-patterns.js";

/**
 * Finds the projects a folder contains (docs/content/several-projects.md). Cheap: reads manifests only, before any
 * plugin runs. The root itself is never a candidate, and a candidate inside another candidate is part of it.
 */
export class ProjectDetector {
  private static readonly MARKER_ORDER: ProjectMarker[] = ["qualis", "workspace", "csproj", "package.json"];

  private readonly found = new Map<string, ProjectCandidate>();

  private constructor(private readonly root: string) {}

  static async detect(
    rootDir: string,
    options: { maxDepth?: number; respectGitignore?: boolean } = {},
  ): Promise<ProjectDetection> {
    const detector = new ProjectDetector(path.resolve(rootDir));
    const maxDepth = options.maxDepth ?? 4;
    const workspaces = WorkspacePatterns.of(detector.root);

    if (workspaces) {
      await detector.addWorkspaces(workspaces);
    }

    await detector.addMarkers(maxDepth, options.respectGitignore ?? true, workspaces !== null);
    await detector.addAnalysed(maxDepth);

    const sorted = [...detector.found.values()].sort((a, b) => Strings.compare(a.path, b.path));
    const candidates = sorted.filter((c) => !sorted.some((o) => o !== c && c.path.startsWith(`${o.path}/`)));

    for (const c of candidates) {
      c.markers.sort((a, b) => ProjectDetector.MARKER_ORDER.indexOf(a) - ProjectDetector.MARKER_ORDER.indexOf(b));
    }

    return { candidates, workspaces, defaultName: detector.defaultName() };
  }

  /** Candidates selected by default: every project but the .NET test projects. */
  static defaultMembers(detection: ProjectDetection): ProjectCandidate[] {
    return detection.candidates.filter((c) => !c.test);
  }

  /** True when Qualis must ask how to analyse the folder: at least two projects other than the root. */
  static hasSeveralProjects(detection: ProjectDetection): boolean {
    return ProjectDetector.defaultMembers(detection).length >= 2;
  }

  /** A candidate, or one more marker of a known one (a .csproj names it best). */
  private add(dir: string, marker: ProjectMarker, name: string | undefined, file: string | null, test = false): void {
    const existing = this.found.get(dir);

    if (!existing) {
      this.found.set(dir, { path: dir, name: name ?? path.posix.basename(dir), markers: [marker], file, test });

      return;
    }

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
  }

  private async addWorkspaces(workspaces: string[]): Promise<void> {
    for (const dir of await ProjectFolders.matchFolders(this.root, workspaces)) {
      const pkg = ProjectFolders.readJson(path.join(this.root, dir, "package.json"));

      if (pkg) {
        this.add(dir, "workspace", typeof pkg["name"] === "string" ? pkg["name"] : undefined, `${dir}/package.json`);
      }
    }
  }

  /**
   * The folders with a .csproj, a package.json (unless workspace declarations define the JavaScript projects exactly)
   * or a configuration file.
   */
  private async addMarkers(maxDepth: number, respectGitignore: boolean, hasWorkspaces: boolean): Promise<void> {
    for (const file of await ProjectFolders.markerFiles(this.root, maxDepth, respectGitignore)) {
      const dir = path.posix.dirname(file);
      const name = path.posix.basename(file);
      const csproj = name.toLowerCase().endsWith(".csproj");
      // Package manifests below test folders are fixtures; .NET test projects often live in tests/ and are listed.
      const testData = !csproj && dir.split("/").some((p) => ProjectFolders.TEST_DATA.has(p.toLowerCase()));

      if (csproj) {
        const projectName = name.slice(0, -".csproj".length);

        this.add(
          dir,
          "csproj",
          projectName,
          file,
          ProjectFolders.isTestProject(path.join(this.root, file), projectName),
        );
      } else if (name === "package.json" && !testData && !hasWorkspaces) {
        const pkgName = ProjectFolders.readJson(path.join(this.root, file))?.["name"];

        if (typeof pkgName === "string" && pkgName.trim()) {
          this.add(dir, "package.json", pkgName.trim(), file);
        }
      } else if (name !== "package.json" && !testData) {
        this.add(dir, "qualis", SolutionConfig.manifestName(path.join(this.root, dir)), null);
      }
    }
  }

  /** Sub-folders analysed on their own: their `.qualis/` is usually git-ignored, so it is looked for on disk. */
  private async addAnalysed(maxDepth: number): Promise<void> {
    const analysed = await fg(["**/.qualis"], {
      cwd: this.root,
      onlyDirectories: true,
      dot: true,
      deep: maxDepth,
      followSymbolicLinks: false,
      ignore: [...[...ProjectFolders.SKIPPED].map((d) => `**/${d}/**`), "**/.git/**"],
    });

    for (const q of analysed) {
      const dir = path.posix.dirname(q);
      const skipped =
        dir === "." ||
        dir
          .split("/")
          .some(
            (p) => p.startsWith(".") || ProjectFolders.SKIPPED.has(p) || ProjectFolders.TEST_DATA.has(p.toLowerCase()),
          );

      if (!skipped && existsSync(path.join(this.root, q, "report.json"))) {
        this.add(dir, "qualis", SolutionConfig.manifestName(path.join(this.root, dir)), null);
      }
    }
  }

  /** Default solution name: the root's .sln/.slnx, otherwise the root package.json name, otherwise the folder name. */
  private defaultName(): string {
    try {
      const sln = readdirSync(this.root)
        .filter((f) => /\.slnx?$/i.test(f))
        .sort((a, b) => Strings.compare(a, b))[0];

      if (sln) {
        return sln.replace(/\.slnx?$/i, "");
      }
    } catch {
      // An unreadable root.
    }

    const rootName = ProjectFolders.readJson(path.join(this.root, "package.json"))?.["name"];

    return typeof rootName === "string" && rootName.trim() ? rootName.trim() : path.basename(this.root);
  }
}
