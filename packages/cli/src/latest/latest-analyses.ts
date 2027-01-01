import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { TrustStore } from "../trust-store.js";
import type { LatestAnalysis } from "./latest-analysis.js";

/**
 * The latest analyses made on this machine, one file for each project. They are kept beside the answers to the trust
 * question, outside every repository: a repository that contains a report can never pass it off as an analysis.
 */
export class LatestAnalyses {
  constructor(private readonly folder = path.join(path.dirname(TrustStore.defaultFile()), "analyses")) {}

  /** The latest analysis of a project with its results in `outputDir`; null when none is known. */
  find(baseDir: string, outputDir: string): LatestAnalysis | null {
    try {
      const data: unknown = JSON.parse(readFileSync(this.file(baseDir, outputDir), "utf8"));

      return LatestAnalyses.isAnalysis(data) ? data : null;
    } catch {
      return null;
    }
  }

  /** Remembers an analysis in place of the earlier one. */
  save(baseDir: string, outputDir: string, analysis: LatestAnalysis): void {
    try {
      mkdirSync(this.folder, { recursive: true, mode: 0o700 });
      writeFileSync(this.file(baseDir, outputDir), `${JSON.stringify(analysis)}\n`, { mode: 0o600 });
    } catch {
      // A home folder that cannot be written: the next analysis is a complete one.
    }
  }

  private file(baseDir: string, outputDir: string): string {
    const name = createHash("sha256")
      .update(JSON.stringify([baseDir, outputDir]))
      .digest("hex");

    return path.join(this.folder, `${name}.json`);
  }

  private static isAnalysis(value: unknown): value is LatestAnalysis {
    if (typeof value !== "object" || value === null) {
      return false;
    }

    const entry = new Map(Object.entries(value));

    return ["sources", "produced", "report"].every((key) => typeof entry.get(key) === "string");
  }
}
