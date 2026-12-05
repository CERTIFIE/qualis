import path from "node:path";

/** Converts a path to forward slashes. */
export function toPosix(p: string): string {
  return p.split(path.sep).join("/");
}

/** Path of `absolute` relative to `baseDir`, with forward slashes; null when outside baseDir. */
export function relativeTo(baseDir: string, absolute: string): string | null {
  const rel = path.relative(baseDir, absolute);

  if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) {
    return null;
  }

  return toPosix(rel);
}

/** Ordinal (code unit) string comparison: deterministic regardless of the system locale. */
export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The real location of `target`, which may not exist yet: the links of the part that exists are resolved, the
 * rest is appended as written.
 */
export async function realLocation(target: string): Promise<string> {
  const { realpath } = await import("node:fs/promises");
  let existing = path.resolve(target);
  const rest: string[] = [];

  for (;;) {
    try {
      return path.join(await realpath(existing), ...rest);
    } catch {
      const parent = path.dirname(existing);

      if (parent === existing) {
        return path.join(existing, ...rest);
      }

      rest.unshift(path.basename(existing));
      existing = parent;
    }
  }
}

/** Raised when the analysed project would make Qualis write outside it. */
export class OutsideProjectError extends Error {}

/**
 * Throws an OutsideProjectError when `target` (existing or not) leads outside `root`, for example through a
 * configured `../other` or a committed symbolic link. `what` names the location in the message.
 */
export async function assertInsideProject(root: string, target: string, what: string): Promise<void> {
  const [realRoot, realTarget] = await Promise.all([realLocation(root), realLocation(target)]);

  if (realTarget !== realRoot && relativeTo(realRoot, realTarget) === null) {
    throw new OutsideProjectError(
      `${what} ${path.relative(root, target) || "."} leads outside the analysed project (to ${realTarget}), which is not trusted: ` +
        "check why the repository points there. Pass --output <dir> to choose the folder yourself, or --trust for a repository you trust",
    );
  }
}
