import { readFile } from "node:fs/promises";
import path from "node:path";
import { stripBom } from "@qualis/plugin-api";
import type { Ecosystem, LockedPackage } from "../locked-package.js";
import type { ManifestNote } from "./manifest-note.js";
import type { ManifestRead } from "./manifest-read.js";

/** The manifest files found in a project, by folder, and what reading them gives: manifests and notes. */
export class ManifestFiles {
  readonly manifests: ManifestRead[] = [];
  /** Folder → names of its manifest files (paths relative to the project, forward slashes). */
  readonly byDir = new Map<string, Set<string>>();

  constructor(
    readonly baseDir: string,
    /** The manifest files, relative to the project. */
    readonly found: readonly string[],
    readonly notes: ManifestNote[],
  ) {
    for (const f of found) {
      const dir = ManifestFiles.dirOf(f);

      this.byDir.set(dir, (this.byDir.get(dir) ?? new Set()).add(path.posix.basename(f)));
    }
  }

  static dirOf(rel: string): string {
    return path.posix.dirname(rel);
  }

  /** A file of the project, without byte order mark. */
  async read(rel: string): Promise<string> {
    return stripBom(await readFile(path.join(this.baseDir, rel), "utf8"));
  }

  /** The manifest files whose name is `name`. */
  named(name: string): string[] {
    return this.found.filter((f) => path.posix.basename(f) === name);
  }

  warn(message: string, file?: string): void {
    this.notes.push({ level: "warning", message, ...(file !== undefined && { path: file }) });
  }

  info(message: string, file: string): void {
    this.notes.push({ level: "info", message, path: file });
  }

  /** Reads a manifest with `parse`; one that cannot be read is a warning. */
  async attempt(
    rel: string,
    ecosystem: Ecosystem,
    kind: string,
    parse: (text: string) => LockedPackage[],
  ): Promise<void> {
    try {
      this.manifests.push({ path: rel, ecosystem, kind, packages: parse(await this.read(rel)) });
    } catch (error) {
      this.warn(`Cannot read ${kind} ${rel}, its dependencies are not checked: ${(error as Error).message}`, rel);
    }
  }
}
