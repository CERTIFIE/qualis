import { readdir, realpath, stat } from "node:fs/promises";
import path from "node:path";
import type { DiscoveredProject } from "./discovered-project";
import type { DiscoveryLimits } from "./discovery-limits";
import type { QualisFolder } from "./qualis-folder";

type Folder = { dir: string; rel: string };

/**
 * Finds the project folders (with a `.qualis/`) at or below a folder, breadth first: at most `maxDepth` levels,
 * hidden, dependency and build-output folders skipped. Every folder is resolved with realpath and kept inside the
 * root, so `..` segments and symbolic links cannot escape it or loop.
 */
export class ProjectDiscovery {
  /** Dependency and build-output folders: never searched for projects (hidden folders such as .git neither). */
  private static readonly SKIPPED = new Set(["node_modules", "bin", "obj", "dist", "build", "target", "vendor"]);
  private readonly found: DiscoveredProject[] = [];
  private readonly seen = new Set<string>();

  private constructor(
    private readonly root: string,
    /** Folders that may still be read. */
    private budget: number,
  ) {}

  /** Never searches the root itself: a whole workspace is not a solution. */
  static async search(root: string, folder: string, limits: DiscoveryLimits = {}): Promise<DiscoveredProject[]> {
    const search = new ProjectDiscovery(await realpath(/*turbopackIgnore: true*/ root), limits.maxFolders ?? 5000);

    return search.from(folder, limits.maxDepth ?? 4);
  }

  /** Whether a sub-folder can hold projects: not hidden, not dependencies nor build outputs. */
  static isSearched(name: string): boolean {
    return !name.startsWith(".") && !ProjectDiscovery.SKIPPED.has(name);
  }

  private async from(folder: string, maxDepth: number): Promise<DiscoveredProject[]> {
    const start = await realpath(folder).catch(() => this.root);

    if (start === this.root || !this.isInside(start)) {
      return [];
    }

    await this.visit({ dir: start, rel: "" });
    let level: Folder[] = [{ dir: start, rel: "" }];

    for (let depth = 1; depth <= maxDepth && level.length && this.budget > 0; depth++) {
      level = await this.below(level);
    }

    return this.found.sort((a, b) => a.rel.localeCompare(b.rel));
  }

  /** The folders one level below the given ones, each looked at once. */
  private async below(level: readonly Folder[]): Promise<Folder[]> {
    const next: Folder[] = [];

    for (const { dir, rel } of level) {
      const names = await ProjectDiscovery.subfolders(dir);
      const allowed = names.slice(0, Math.max(0, this.budget));

      this.budget -= names.length;

      for (const name of allowed) {
        const real = await this.resolve(path.join(dir, name));

        if (real) {
          // Folders are read through their real path; `rel` follows the names as listed (a link keeps its own name).
          const folder = { dir: real, rel: rel ? `${rel}/${name}` : name };

          await this.visit(folder);
          next.push(folder);
        }
      }
    }

    return next;
  }

  /** The real path of a folder inside the root not seen yet, or null. */
  private async resolve(folder: string): Promise<string | null> {
    try {
      const real = await realpath(folder);

      return !this.seen.has(real) && this.isInside(real) && (await stat(real)).isDirectory() ? real : null;
    } catch {
      return null;
    }
  }

  /** Remembers a folder, and adds it to the results when it has a `.qualis/`. */
  private async visit({ dir, rel }: Folder): Promise<void> {
    this.seen.add(dir);
    const qualis = await ProjectDiscovery.inspect(dir);

    if (qualis) {
      this.found.push({ path: dir, rel, qualis });
    }
  }

  private isInside(target: string): boolean {
    return target === this.root || target.startsWith(this.root.endsWith(path.sep) ? this.root : this.root + path.sep);
  }

  /** What a project folder's `.qualis/` contains, without parsing the reports; null when there is no `.qualis/`. */
  private static async inspect(folder: string): Promise<QualisFolder | null> {
    const dir = path.join(/*turbopackIgnore: true*/ folder, ".qualis");
    const info = await stat(dir).catch(() => null);

    if (!info?.isDirectory()) {
      return null;
    }

    // A missing file or folder counts as none.
    const report = await stat(path.join(dir, "report.json")).catch(() => null);
    const history = await readdir(path.join(dir, "history"), { withFileTypes: true }).catch(() => []);
    const files = history.filter((e) => e.isFile() && /\.json$/i.test(e.name)).length;

    return { analyses: files || (report?.isFile() ? 1 : 0) };
  }

  private static async subfolders(dir: string): Promise<string[]> {
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);

    return entries
      .filter((e) => (e.isDirectory() || e.isSymbolicLink()) && ProjectDiscovery.isSearched(e.name))
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
  }
}
