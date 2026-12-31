import { randomUUID } from "node:crypto";
import { mkdir, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Report } from "@qualis/schema";
import { ProjectBoundary } from "./project-boundary.js";
import { SarifExport } from "./sarif-export.js";

/** Writes the report of an analysis: report.json, report.sarif and the history. */
export class ReportWriter {
  /**
   * Writes the report (and SARIF if requested) to the output directory, and keeps
   * a copy in `history/` pruned to the newest `history` analyses. Returns the written paths.
   */
  static async write(
    report: Report,
    outputDir: string,
    formats: ("json" | "sarif")[],
    history = 0,
    options: { confineTo?: string } = {},
  ): Promise<string[]> {
    // The output folder of an untrusted project's configuration (or a committed .qualis link) must not lead elsewhere.
    if (options.confineTo) {
      await ProjectBoundary.assertInside(options.confineTo, outputDir, "The output folder");
    }

    await mkdir(outputDir, { recursive: true });
    const written: string[] = [];

    if (formats.includes("json")) {
      const file = path.join(outputDir, "report.json");

      await ReportWriter.writeAtomic(file, JSON.stringify(report, null, 2) + "\n");
      written.push(file);
    }

    if (history > 0) {
      const dir = path.join(outputDir, "history");

      if (options.confineTo) {
        await ProjectBoundary.assertInside(options.confineTo, dir, "The history folder");
      }

      await mkdir(dir, { recursive: true });
      const file = path.join(dir, `${report.analysis.finishedAt.replace(/[-:.]/g, "")}.json`);

      await ReportWriter.writeAtomic(file, JSON.stringify(report) + "\n");
      written.push(file);
      // Timestamped names sort chronologically.
      const kept = (await readdir(dir)).filter((f) => /^\d{8}T\d{6,9}Z\.json$/.test(f)).sort();

      for (const old of kept.slice(0, Math.max(0, kept.length - history))) {
        await rm(path.join(dir, old), { force: true });
      }
    }

    if (formats.includes("sarif")) {
      const file = path.join(outputDir, "report.sarif");

      await ReportWriter.writeAtomic(file, JSON.stringify(SarifExport.of(report), null, 2) + "\n");
      written.push(file);
    }

    return written;
  }

  /** Writes a file through a temporary file and a rename, so that readers (the UI polls report.json) never see half of it. */
  private static async writeAtomic(file: string, content: string): Promise<void> {
    const temp = `${file}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;

    try {
      await writeFile(temp, content);
      await rename(temp, file);
    } catch (error) {
      await rm(temp, { force: true });
      throw error;
    }
  }
}
