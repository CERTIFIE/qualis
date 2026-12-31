import { readdir, realpath } from "node:fs/promises";
import path from "node:path";
import type { DiscoveredProject } from "./discovered-project";
import { ProjectDiscovery } from "./project-discovery";
import type { RegisteredProject } from "./registered-project";
import type { RegisteredSolution } from "./registered-solution";
import { SolutionAnalysis } from "./solution-analysis";
import { UrlKeys } from "./url-keys";

/** The project key and name a folder's latest analysis declares, or null when it has none. */
type LatestOf = (folder: string) => Promise<{ key: string; name: string } | null>;

/**
 * The projects and solutions the UI shows, found on disk at every scan; the UI keeps no list of its own and writes
 * nothing. They come from:
 * - the folders given when the UI starts (`qualis ui <folder>…`), each with the projects below it;
 * - the root folder (`QUALIS_BROWSE_ROOT`, `/workspace` in Docker), every project below it.
 *
 * A folder whose latest analysis is a solution analysis (its `.qualis/solution.json`) is a solution of the projects
 * it lists. A project's key is the one its report declares, made unique and safe for a URL; a project none of whose
 * reports can be read has the name of its folder.
 */
export class ProjectSources {
  constructor(
    private readonly folders: readonly string[],
    private readonly root: string | null,
    private readonly latestOf: LatestOf,
  ) {}

  /** The projects and the solutions on disk now. */
  async read(): Promise<{ projects: RegisteredProject[]; solutions: RegisteredSolution[] }> {
    const found = await this.discover();
    const projects: RegisteredProject[] = [];
    const keyOf = new Map<string, string>();
    const add = (folder: string, wanted: string, name: string) => {
      const key = UrlKeys.unique(UrlKeys.isSafe(wanted) ? wanted : ProjectSources.keyOfFolder(folder), [
        ...keyOf.values(),
      ]);

      keyOf.set(folder, key);
      projects.push({ key, name, folder });
    };
    const unreadable: string[] = [];

    for (const project of found.filter((d) => d.qualis.analyses > 0)) {
      const latest = await this.latestOf(project.path);

      if (latest) {
        add(project.path, latest.key, latest.name);
      } else {
        unreadable.push(project.path);
      }
    }

    // Shown too, with what is wrong; after the others, so that they never take the key a report declares.
    for (const folder of unreadable) {
      add(folder, path.basename(folder), path.basename(folder));
    }

    return { projects, solutions: await this.solutions(found, keyOf) };
  }

  /** The folders with a `.qualis/` at or below the start folders and the root, each once, by real path. */
  private async discover(): Promise<DiscoveredProject[]> {
    const byPath = new Map<string, DiscoveredProject>();
    const searches: Array<{ root: string; folder: string }> = [];

    // A start folder is searched within its parent, so that the folder itself is part of the results.
    for (const folder of this.folders) {
      searches.push({ root: path.dirname(path.resolve(folder)), folder: path.resolve(folder) });
    }

    // The root itself is never a project: each of its sub-folders is searched.
    if (this.root) {
      for (const folder of await ProjectSources.subfolders(this.root)) {
        searches.push({ root: this.root, folder });
      }
    }

    for (const search of searches) {
      for (const project of await ProjectDiscovery.search(search.root, search.folder)) {
        byPath.set(project.path, project);
      }
    }

    return [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path));
  }

  /** The solutions among the found folders, with the keys of the projects their index lists. */
  private async solutions(found: DiscoveredProject[], keyOf: Map<string, string>): Promise<RegisteredSolution[]> {
    const solutions: RegisteredSolution[] = [];

    for (const folder of found) {
      const index = await SolutionAnalysis.latest(folder.path);

      if (!index) {
        continue;
      }

      const below = found
        .filter((d) => d.path.startsWith(`${folder.path}${path.sep}`))
        .map((d) => ({ ...d, rel: path.relative(folder.path, d.path).split(path.sep).join("/") }));
      const projects = SolutionAnalysis.members(below, index).flatMap((d) => keyOf.get(d.path) ?? []);
      const id = UrlKeys.unique(
        UrlKeys.ofSolution(index.name),
        solutions.map((s) => s.id),
      );

      solutions.push({ id, name: index.name, folder: folder.path, projects });
    }

    return solutions;
  }

  /** A key for a folder whose report declares none usable: its name, reduced to safe characters. */
  private static keyOfFolder(folder: string): string {
    const key = path.basename(folder).replace(/[^A-Za-z0-9._-]+/g, "-");

    return UrlKeys.isSafe(key) ? key : "project";
  }

  /** The sub-folders of a folder that can hold projects: not hidden, not dependencies nor build outputs. */
  private static async subfolders(folder: string): Promise<string[]> {
    try {
      const real = await realpath(folder);
      const entries = await readdir(real, { withFileTypes: true });

      return entries
        .filter((e) => e.isDirectory() && ProjectDiscovery.isSearched(e.name))
        .map((e) => path.join(real, e.name));
    } catch {
      return [];
    }
  }
}
