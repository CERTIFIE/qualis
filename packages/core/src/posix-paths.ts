import path from "node:path";

/** Paths with forward slashes, as the report and the configuration write them. */
export class PosixPaths {
  /** Converts a path to forward slashes. */
  static toPosix(p: string): string {
    return p.split(path.sep).join("/");
  }

  /** Path of `absolute` relative to `baseDir`, with forward slashes; null when outside baseDir. */
  static relativeTo(baseDir: string, absolute: string): string | null {
    const rel = path.relative(baseDir, absolute);

    if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) {
      return null;
    }

    return PosixPaths.toPosix(rel);
  }
}
