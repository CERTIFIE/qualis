import { realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { TextRange } from "@qualis/schema";
import { PosixPaths } from "../posix-paths.js";

/** Where the issues of a report are: the project file of a path or URI, and a range that is always valid. */
export class ReportLocations {
  private readonly roots: string[];

  constructor(private readonly baseDir: string) {
    this.roots = [baseDir];

    try {
      const real = realpathSync(baseDir);

      if (real !== baseDir) {
        this.roots.push(real);
      }
    } catch {
      // baseDir exists: it was analysed.
    }
  }

  /** A range from the numbers a report wrote: missing or invalid values default to the start, the end after it. */
  static range(startLine: unknown, startColumn: unknown, endLine: unknown, endColumn: unknown): TextRange {
    const int = (v: unknown, fallback: number) =>
      typeof v === "number" && Number.isInteger(v) && v >= 1 ? v : fallback;
    const sl = int(startLine, 1);
    const sc = int(startColumn, 1);
    const el = Math.max(int(endLine, sl), sl);
    const ec = int(endColumn, sc + 1);

    return { startLine: sl, startColumn: sc, endLine: el, endColumn: el === sl && ec <= sc ? sc + 1 : ec };
  }

  /** The project-relative path of a path or `file:` URI of a report; null when it is outside the project. */
  projectPath(location: string): string | null {
    let absolute: string;

    try {
      absolute = location.startsWith("file:")
        ? fileURLToPath(location)
        : path.resolve(this.baseDir, decodeURIComponent(location));
    } catch {
      return null;
    }

    const rel = this.roots.map((root) => PosixPaths.relativeTo(root, absolute)).find((r) => r !== null);

    if (rel !== undefined) {
      return rel;
    }

    try {
      return PosixPaths.relativeTo(this.roots.at(-1) ?? this.baseDir, realpathSync(absolute));
    } catch {
      return null;
    }
  }
}
