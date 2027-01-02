import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { PROJECT_TAGS, SOLUTION_SCHEMA_VERSION, type ProjectTag, type SolutionIndex } from "@qualis/schema";
import { ProjectBoundary } from "../project-boundary.js";
import { ProjectFolders } from "./project-folders.js";

/** The members a solution index lists. */
export type IndexedSolution = {
  name: string;
  members: Array<{ path: string; key: string; name: string; report?: string; tags?: ProjectTag[] }>;
};

/** `<output>/solution.json`: the index of the reports of a solution's members. */
export class SolutionIndexFile {
  /** Path of the solution index in the root's output folder. */
  static path(rootDir: string, outputDir = ".qualis"): string {
    return path.join(path.resolve(rootDir, outputDir), "solution.json");
  }

  /** Reads `<output>/solution.json` of a folder; null when there is none (or it is not readable JSON). */
  static read(rootDir: string, outputDir = ".qualis"): SolutionIndex | null {
    const data = ProjectFolders.readJson(SolutionIndexFile.path(rootDir, outputDir));

    return SolutionIndexFile.isIndex(data) ? data : null;
  }

  /** Writes `<output>/solution.json` atomically; returns its path. */
  static async write(
    rootDir: string,
    outputDir: string,
    solution: IndexedSolution,
    options: { confine?: boolean } = {},
  ): Promise<string> {
    const file = SolutionIndexFile.path(rootDir, outputDir);

    if (options.confine) {
      await ProjectBoundary.assertInside(rootDir, path.dirname(file), "The output folder");
    }

    await mkdir(path.dirname(file), { recursive: true });

    const index: SolutionIndex = {
      schemaVersion: SOLUTION_SCHEMA_VERSION,
      name: solution.name,
      analyzedAt: new Date().toISOString(),
      tags: PROJECT_TAGS.filter((tag) => solution.members.some((m) => m.tags?.includes(tag))),
      members: solution.members.map((m) => ({
        path: m.path,
        key: m.key,
        name: m.name,
        ...(m.report && { report: m.report }),
        ...(m.tags && { tags: m.tags }),
      })),
    };
    const temp = `${file}.${process.pid}.tmp`;

    await writeFile(temp, JSON.stringify(index, null, 2) + "\n");
    await rename(temp, file);

    return file;
  }

  /** A solution index has its list of members; its other fields are read as the schema says. */
  private static isIndex(data: Record<string, unknown> | null): data is Record<string, unknown> & SolutionIndex {
    return data !== null && Array.isArray(data["members"]);
  }
}
