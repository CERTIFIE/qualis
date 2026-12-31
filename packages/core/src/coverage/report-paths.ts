import path from "node:path";
import { PosixPaths } from "../posix-paths.js";

/**
 * Maps the paths a coverage report writes to the files of the project: through the project root, the report's
 * folder and its source roots, then, for reports written on another machine or in a container, by a unique suffix.
 */
export class ReportPaths {
  private readonly byName = new Map<string, string[]>();

  constructor(
    private readonly baseDir: string,
    private readonly projectFiles: ReadonlySet<string>,
  ) {
    for (const file of projectFiles) {
      const name = file.slice(file.lastIndexOf("/") + 1);

      this.byName.set(name, [...(this.byName.get(name) ?? []), file]);
    }
  }

  /** The project file (relative path) a reported path stands for, or null. */
  resolve(reported: string, roots: readonly string[]): string | null {
    const normalized = reported.replaceAll("\\", "/");
    const absolute = path.isAbsolute(reported) || /^[a-zA-Z]:\//.test(normalized);
    const candidates = absolute ? [reported] : [...roots, this.baseDir].map((root) => path.resolve(root, reported));
    const direct = candidates
      .map((c) => PosixPaths.relativeTo(this.baseDir, c))
      .find((rel) => rel && this.projectFiles.has(rel));

    if (direct) {
      return direct;
    }

    // A relative path shorter than the project path (JaCoCo's `package/File.java`) matches the end of a project file.
    const name = normalized.slice(normalized.lastIndexOf("/") + 1);
    const matches = (this.byName.get(name) ?? []).filter(
      (f) => normalized.endsWith(`/${f}`) || normalized === f || f.endsWith(`/${normalized}`),
    );

    return matches.length === 1 ? (matches[0] ?? null) : null;
  }
}
