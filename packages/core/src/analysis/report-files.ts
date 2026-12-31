import { realpath, stat } from "node:fs/promises";
import path from "node:path";
import fg from "fast-glob";
import { FileDiscovery } from "../file-discovery.js";
import { PosixPaths } from "../posix-paths.js";

/** The report files of other tools (coverage, tests, external issues) the configuration names by patterns. */
export class ReportFiles {
  /** The files that match the patterns and stay inside the project; `onOutside` hears of the others. */
  static async glob(patterns: string[], baseDir: string, onOutside: (file: string) => void): Promise<string[]> {
    if (patterns.length === 0) {
      return [];
    }

    const found = await fg(patterns, {
      cwd: baseDir,
      absolute: true,
      dot: true,
      onlyFiles: true,
      ignore: ["**/node_modules/**"],
    });
    // Reports are read only from inside the project, even through a symbolic link (see FileDiscovery).
    const realBase = await realpath(baseDir);
    const inside: string[] = [];

    for (const file of new Set(found)) {
      if (await FileDiscovery.isInside(realBase, file)) {
        inside.push(file);
      } else {
        onOutside(PosixPaths.toPosix(path.relative(baseDir, file)));
      }
    }

    return inside.sort();
  }

  /** Reports that are older than `since` (ms), e.g. not rewritten by the `tests.run` commands. */
  static async olderThan(files: string[], since: number): Promise<string[]> {
    const old: string[] = [];

    // One second of tolerance for file systems with a coarse modification time.
    for (const file of files) {
      if ((await stat(file)).mtimeMs < since - 1000) {
        old.push(file);
      }
    }

    return old;
  }
}
