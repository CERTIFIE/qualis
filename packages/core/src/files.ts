import { lstat, realpath, stat } from "node:fs/promises";
import path from "node:path";
import fg from "fast-glob";
import picomatch from "picomatch";
import { isGitWorkTree, listGitFiles } from "./git.js";
import { relativeTo } from "./paths.js";

export interface DiscoveredFile {
  /** Relative to the project root, forward slashes. */
  path: string;
  absolutePath: string;
  size: number;
}

export interface SkippedFile {
  path: string;
  reason: string;
  /** A symbolic link that leads outside the project. */
  outside?: boolean;
}

/** Files larger than this are skipped (generated or minified code). */
export const MAX_FILE_SIZE = 2 * 1024 * 1024;

export function matcher(patterns: string[]): (file: string) => boolean {
  if (patterns.length === 0) {
    return () => false;
  }

  return picomatch(patterns, { dot: true });
}

/**
 * Lists the files of a project that match `include` and not `exclude`.
 * Inside a git work tree with `respectGitignore`, files ignored by git are skipped.
 *
 * Only regular files inside the project are returned: a symbolic link is followed only when its target is
 * inside `baseDir` too, so a committed link (to `~/.ssh/id_rsa`, `/proc/self/environ`…) cannot bring a file
 * from outside the project into the analysis or the report. Devices, FIFOs and sockets are skipped.
 */
export async function discoverFiles(
  baseDir: string,
  options: { include: string[]; exclude: string[]; respectGitignore: boolean },
): Promise<{ files: DiscoveredFile[]; skipped: SkippedFile[] }> {
  const isIncluded = matcher(options.include);
  const isExcluded = matcher(options.exclude);
  let candidates: string[];

  if (options.respectGitignore && (await isGitWorkTree(baseDir))) {
    candidates = await listGitFiles(baseDir);
  } else {
    // Symbolic links are listed but not entered (onlyFiles would drop them in silence): the loop below keeps the
    // ones that stay inside the project and reports the others.
    candidates = (
      await fg(options.include, {
        cwd: baseDir,
        dot: true,
        onlyFiles: false,
        markDirectories: true,
        followSymbolicLinks: false,
        ignore: options.exclude,
      })
    ).filter((entry) => !entry.endsWith("/"));
  }

  const files: DiscoveredFile[] = [];
  const skipped: SkippedFile[] = [];
  const realBase = await realpath(baseDir);

  for (const rel of candidates.sort()) {
    if (!isIncluded(rel) || isExcluded(rel)) {
      continue;
    }

    const absolutePath = path.join(baseDir, rel);
    let info;

    try {
      await lstat(absolutePath);
    } catch {
      continue; // deleted from the work tree but still tracked
    }

    // A link (the file itself or one of its folders) must lead to a file inside the project.
    if (!(await isInside(realBase, absolutePath))) {
      skipped.push({ path: rel, reason: "symbolic link to a path outside the project", outside: true });
      continue;
    }

    try {
      info = await stat(absolutePath);
    } catch {
      continue;
    }

    if (!info.isFile()) {
      continue;
    }

    if (info.size > MAX_FILE_SIZE) {
      skipped.push({ path: rel, reason: `larger than ${MAX_FILE_SIZE / 1024 / 1024} MB` });
      continue;
    }

    files.push({ path: rel, absolutePath, size: info.size });
  }

  return { files, skipped };
}

/** True when `file`, with every symbolic link resolved, is inside `realBase` (itself already resolved). */
export async function isInside(realBase: string, file: string): Promise<boolean> {
  try {
    return relativeTo(realBase, await realpath(file)) !== null;
  } catch {
    return false;
  }
}
