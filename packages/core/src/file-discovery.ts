import { lstat, realpath, stat } from "node:fs/promises";
import path from "node:path";
import fg from "fast-glob";
import picomatch from "picomatch";
import type { DiscoveredFile } from "./discovered-file.js";
import { GitRepository } from "./git/git-repository.js";
import { OutputFolders } from "./output-folders.js";
import { PosixPaths } from "./posix-paths.js";
import type { SkippedFile } from "./skipped-file.js";

/** What the files of a project are listed with. */
export type DiscoveryOptions = {
  include: string[];
  exclude: string[];
  respectGitignore: boolean;
  /** Lists the files in folders of build outputs and reports too (see OutputFolders). */
  withOutputs?: boolean;
};

/**
 * Lists the files of a project that match `include` and not `exclude`. Inside a git work tree with
 * `respectGitignore`, files ignored by git are skipped. Build outputs and reports are skipped, unless asked for.
 *
 * Only regular files inside the project are returned: a symbolic link is followed only when its target is
 * inside `baseDir` too, so a committed link (to `~/.ssh/id_rsa`, `/proc/self/environ`…) cannot bring a file
 * from outside the project into the analysis or the report. Devices, FIFOs and sockets are skipped.
 */
export class FileDiscovery {
  /** Files larger than this are skipped (generated or minified code). */
  private static readonly MAX_FILE_SIZE = 2 * 1024 * 1024;

  /** A matcher of glob patterns; one that matches nothing without patterns. */
  static matcher(patterns: string[]): (file: string) => boolean {
    if (patterns.length === 0) {
      return () => false;
    }

    return picomatch(patterns, { dot: true });
  }

  static async discover(
    baseDir: string,
    options: DiscoveryOptions,
  ): Promise<{ files: DiscoveredFile[]; skipped: SkippedFile[] }> {
    const isIncluded = FileDiscovery.matcher(options.include);
    const isExcluded = FileDiscovery.matcher(options.exclude);
    const candidates = await FileDiscovery.candidates(baseDir, options);
    const outputs = options.withOutputs ? null : await OutputFolders.of(baseDir);
    const files: DiscoveredFile[] = [];
    const skipped: SkippedFile[] = [];
    const realBase = await realpath(baseDir);

    for (const rel of candidates.sort()) {
      const isListed = isIncluded(rel) && !isExcluded(rel) && !outputs?.has(rel);
      const found = isListed ? await FileDiscovery.check(baseDir, realBase, rel) : null;

      if (found && "reason" in found) {
        skipped.push(found);
      } else if (found) {
        files.push(found);
      }
    }

    return { files, skipped };
  }

  /** True when `file`, with every symbolic link resolved, is inside `realBase` (itself already resolved). */
  static async isInside(realBase: string, file: string): Promise<boolean> {
    try {
      return PosixPaths.relativeTo(realBase, await realpath(file)) !== null;
    } catch {
      return false;
    }
  }

  /** The files git knows (tracked or not ignored), or the files the patterns list. */
  private static async candidates(baseDir: string, options: DiscoveryOptions): Promise<string[]> {
    if (options.respectGitignore && (await GitRepository.isWorkTree(baseDir))) {
      return GitRepository.listFiles(baseDir);
    }

    // Symbolic links are listed but not entered (onlyFiles would drop them in silence): check() keeps the ones that
    // stay inside the project and reports the others.
    const entries = await fg(options.include, {
      cwd: baseDir,
      dot: true,
      onlyFiles: false,
      markDirectories: true,
      followSymbolicLinks: false,
      ignore: options.exclude,
    });

    return entries.filter((entry) => !entry.endsWith("/"));
  }

  /** A file to analyse, a file skipped with its reason, or null for anything that is not a regular file. */
  private static async check(
    baseDir: string,
    realBase: string,
    rel: string,
  ): Promise<DiscoveredFile | SkippedFile | null> {
    const absolutePath = path.join(baseDir, rel);

    try {
      await lstat(absolutePath);
    } catch {
      // Deleted from the work tree but still tracked.
      return null;
    }

    // A link (the file itself or one of its folders) must lead to a file inside the project.
    if (!(await FileDiscovery.isInside(realBase, absolutePath))) {
      return { path: rel, reason: "symbolic link to a path outside the project", outside: true };
    }

    const info = await stat(absolutePath).catch(() => null);

    if (!info?.isFile()) {
      return null;
    }

    if (info.size > FileDiscovery.MAX_FILE_SIZE) {
      return { path: rel, reason: `larger than ${FileDiscovery.MAX_FILE_SIZE / 1024 / 1024} MB` };
    }

    return { path: rel, absolutePath, size: info.size };
  }
}
