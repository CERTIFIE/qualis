import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { GoCoverReport } from "./go-cover-report.js";

/**
 * Maps the import paths of a Go coverage profile to project files, with the go.mod files found above the `.go` files
 * of the project (read once, when first needed). Local packages outside GOPATH (`_/absolute/path/file.go`) are left
 * to ReportPaths.
 */
export class GoModules {
  private modules: Array<{ path: string; dir: string }> | null = null;

  constructor(
    private readonly baseDir: string,
    private readonly projectFiles: ReadonlySet<string>,
  ) {}

  /** The project file of an import path, or null. */
  resolve(reported: string): string | null {
    if (reported.startsWith("_/") || /^_[a-zA-Z]:[\\/]/.test(reported)) {
      return null;
    }

    this.modules ??= this.load();

    for (const mod of this.modules.filter((m) => reported.startsWith(`${m.path}/`))) {
      const rest = reported.slice(mod.path.length + 1);
      const file = mod.dir ? `${mod.dir}/${rest}` : rest;

      if (this.projectFiles.has(file)) {
        return file;
      }
    }

    return null;
  }

  /** The modules of the project, the longest module path first. */
  private load(): Array<{ path: string; dir: string }> {
    const found = new Map<string, string>();
    const seen = new Set<string>();

    for (const file of [...this.projectFiles].filter((f) => f.endsWith(".go"))) {
      const module = this.moduleAbove(path.posix.dirname(file), seen);

      if (module) {
        found.set(module.path, module.dir);
      }
    }

    return [...found].map(([p, dir]) => ({ path: p, dir })).sort((a, b) => b.path.length - a.path.length);
  }

  /** The module of the nearest go.mod at or above a folder, once per folder. */
  private moduleAbove(start: string, seen: Set<string>): { path: string; dir: string } | undefined {
    for (let dir = start; !seen.has(dir); dir = path.posix.dirname(dir)) {
      seen.add(dir);
      const goMod = path.join(this.baseDir, dir, "go.mod");

      if (existsSync(goMod)) {
        const module = GoCoverReport.modulePath(readFileSync(goMod, "utf8"));

        return module ? { path: module, dir: dir === "." ? "" : dir } : undefined;
      }

      if (dir === ".") {
        return undefined;
      }
    }

    return undefined;
  }
}
