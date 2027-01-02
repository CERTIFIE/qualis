import { readFileSync } from "node:fs";
import path from "node:path";
import type { AnalyzeFileRequest } from "@qualis/plugin-api";

const IMPORT = /\b(?:from|require\()\s*["'](?:react|preact)(?:\/[\w/-]+)?["']/;
const PACKAGE = /"(?:react|preact|next|@types\/react)"\s*:/;

/** Tells which files belong to a project with React, from what they import and from the `package.json` above them. */
export class ReactProjects {
  private readonly folders = new Map<string, boolean>();

  constructor(private readonly baseDir: string) {}

  includes({ file, content }: Pick<AnalyzeFileRequest, "file" | "content">): boolean {
    return IMPORT.test(content) || this.asksForReact(path.posix.dirname(file.path));
  }

  private asksForReact(folder: string): boolean {
    const known = this.folders.get(folder);

    if (known !== undefined) {
      return known;
    }

    const parent = path.posix.dirname(folder);
    const asks = PACKAGE.test(this.manifestOf(folder)) || (parent !== folder && this.asksForReact(parent));

    this.folders.set(folder, asks);

    return asks;
  }

  private manifestOf(folder: string): string {
    try {
      return readFileSync(path.join(this.baseDir, folder, "package.json"), "utf8");
    } catch {
      return "";
    }
  }
}
