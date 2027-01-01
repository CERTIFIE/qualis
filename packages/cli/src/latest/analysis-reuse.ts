import { existsSync } from "node:fs";
import path from "node:path";
import {
  AnalysisInputs,
  ReportFingerprint,
  ReusableReport,
  type AnalyzeOptions,
  type ProjectFiles,
  type ResolvedConfig,
} from "@qualis/core";
import type { Report } from "@qualis/schema";
import { ReportFile } from "../report/report-file.js";
import { Trust } from "../trust.js";
import { TrustStore } from "../trust-store.js";
import { LatestAnalyses } from "./latest-analyses.js";

/** Where an analysis writes, and in which formats. */
type Output = { dir: string; formats: ("json" | "sarif")[]; history: number };

/**
 * Shows the result of the latest analysis of a project again when a new one would find the same, and remembers each
 * analysis for the next time.
 */
export class AnalysisReuse {
  private readonly analyses = new LatestAnalyses();

  private constructor(
    private readonly inputs: AnalysisInputs,
    private readonly output: Output,
  ) {}

  /**
   * Reads the inputs of an analysis. Null when the project provides a plugin that cannot be read whole: it could change
   * unseen, so its analyses are never reused.
   */
  static async prepare(
    files: ProjectFiles,
    options: AnalyzeOptions,
    config: ResolvedConfig,
    output: Output,
  ): Promise<AnalysisReuse | null> {
    const code = AnalysisReuse.projectCode(config, options);

    if (code === null) {
      return null;
    }

    const inputs = await AnalysisInputs.read(files, options, output.dir, [output.formats, output.history, code]);

    return new AnalysisReuse(inputs, output);
  }

  /** The latest report and its files, when nothing it depends on has changed. */
  find(): { report: Report; written: string[] } | null {
    const { config, sources, produced } = this.inputs;
    const latest = this.analyses.find(config.baseDir, this.output.dir);

    if (latest?.sources !== sources || latest.produced !== produced) {
      return null;
    }

    const written = this.output.formats.map((format) => path.join(this.output.dir, `report.${format}`));
    const report = written.every((file) => existsSync(file)) ? this.read() : null;

    if (report?.fingerprint?.value !== latest.report || !ReusableReport.is(report, config)) {
      return null;
    }

    return { report, written };
  }

  /** Remembers the analysis made from these inputs. */
  async save(report: Report): Promise<void> {
    const { config, sources } = this.inputs;
    const produced = await this.inputs.producedAfter();

    if (produced !== null && report.fingerprint) {
      this.analyses.save(config.baseDir, this.output.dir, { sources, produced, report: report.fingerprint.value });
    }
  }

  /** The report in the output folder, when its data are still those of its fingerprint. */
  private read(): Report | null {
    try {
      const report = ReportFile.read(path.join(this.output.dir, "report.json"));

      return ReportFile.isReport(report) && ReportFingerprint.check(report) === "match" ? report : null;
    } catch {
      return null;
    }
  }

  /** The digest of the code of a trusted project that the analysis runs, empty without any; null when it is not known. */
  private static projectCode(config: ResolvedConfig, options: AnalyzeOptions): string | null {
    if (!options.trustProject) {
      return "";
    }

    const root = options.parentConfig?.dir ?? config.baseDir;
    const request = Trust.request(path.relative(root, config.baseDir), config, {
      resolveFrom: options.resolvePluginsFrom ?? [],
      commandsOverridden: true,
    });

    return request === null ? "" : new TrustStore().fingerprint(root, [request]);
  }
}
