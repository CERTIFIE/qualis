import "server-only";
import path from "node:path";
import { ProjectStore } from "./projects/project-store";

/**
 * Where the UI finds the projects it shows; it writes nothing. Both are known only at run time: keep them out of the
 * build-time file tracing.
 */
export class Workspace {
  /** The folders given when the UI starts (`qualis ui <folder>…`): QUALIS_FOLDERS, separated like PATH. */
  static readonly FOLDERS: readonly string[] = /*turbopackIgnore: true*/ (process.env.QUALIS_FOLDERS ?? "")
    .split(path.delimiter)
    .filter(Boolean)
    .map((folder) => path.resolve(folder));

  /** A root folder whose projects are all shown (Docker: /workspace); unset, none. */
  static readonly ROOT = process.env.QUALIS_BROWSE_ROOT
    ? path.resolve(/*turbopackIgnore: true*/ process.env.QUALIS_BROWSE_ROOT)
    : null;

  /** The store of every project, created at the first use and shared by all the requests. */
  static store(): ProjectStore {
    globalThis.qualisStore ??= new ProjectStore({
      folders: Workspace.FOLDERS,
      root: Workspace.ROOT,
      ttlMs: Number(process.env.QUALIS_SCAN_INTERVAL_MS ?? 2000),
    });

    return globalThis.qualisStore;
  }
}
