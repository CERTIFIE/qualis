import { readFile, stat } from "node:fs/promises";
import type { Report } from "@qualis/schema";
import { GateReasons } from "../gate-reasons";
import type { AnalysisSummary } from "./analysis-summary";
import type { CachedFile } from "./cached-file";
import type { StoreDiagnostic } from "./store-diagnostic";
import { ReportValidator } from "./report-validator";

/** What reading a file gives: its report, or why there is none. */
type Reading = { ok: true; report: Report } | ({ ok: false } & Omit<StoreDiagnostic, "file">);

/**
 * Reads report files and keeps what they say: the summary of every file, by its modification time and size, and the
 * whole report of the last ones used.
 */
export class ReportCache {
  private readonly files = new Map<string, CachedFile>();
  /** Parsed reports, least recently used first. */
  private readonly reports = new Map<string, Report>();
  /** Number of files parsed so far (for tests and diagnostics). */
  parseCount = 0;

  constructor(private readonly maxReports: number) {}

  /** The analysis of a file, or why it cannot be read; undefined when there is no such file. */
  async summary(file: string): Promise<CachedFile["content"] | undefined> {
    const info = await stat(file).catch(() => null);

    if (!info?.isFile()) {
      return undefined;
    }

    const cached = this.files.get(file);

    if (cached?.mtimeMs === info.mtimeMs && cached.size === info.size) {
      return cached.content;
    }

    this.reports.delete(file);
    const read = await this.read(file);
    const content = read.ok ? ReportCache.summarize(read.report, file) : { problem: read.problem, reason: read.reason };

    this.files.set(file, { mtimeMs: info.mtimeMs, size: info.size, content });

    return content;
  }

  /** The whole report of a file; undefined when it cannot be read. */
  async report(file: string): Promise<Report | undefined> {
    const cached = this.reports.get(file);

    if (cached) {
      this.remember(file, cached);

      return cached;
    }

    const read = await this.read(file);

    return read.ok ? read.report : undefined;
  }

  /** Forgets the files that are no longer there. */
  keepOnly(files: ReadonlySet<string>): void {
    for (const file of this.files.keys()) {
      if (!files.has(file)) {
        this.files.delete(file);
        this.reports.delete(file);
      }
    }
  }

  private async read(file: string): Promise<Reading> {
    let text: string;

    try {
      text = await readFile(file, "utf8");
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);

      return { ok: false, problem: "unreadable", reason };
    }

    this.parseCount++;
    const check = ReportValidator.parse(text);

    if (!check.ok) {
      return { ok: false, problem: "invalid", reason: check.errors.join("; ") };
    }

    this.remember(file, check.report);

    return check;
  }

  private remember(file: string, report: Report): void {
    this.reports.delete(file);
    this.reports.set(file, report);

    for (const oldest of this.reports.keys()) {
      if (this.reports.size <= this.maxReports) {
        break;
      }

      this.reports.delete(oldest);
    }
  }

  private static summarize(report: Report, file: string): AnalysisSummary {
    const o = report.measures.overall;

    return {
      id: report.analysis.id,
      file,
      finishedAt: report.analysis.finishedAt,
      branch: report.analysis.vcs?.branch ?? null,
      revision: report.analysis.vcs?.revision ?? null,
      gate: report.qualityGate.status,
      gateReasons: GateReasons.of(report.qualityGate),
      ratings: o.ratings,
      tags: report.project.tags ?? [],
      coverage: o.coverage?.coverage ?? null,
      linesToCover: o.coverage?.linesToCover ?? null,
      duplication: o.duplication.duplicatedLinesDensity,
      lines: o.lines,
      ncloc: o.ncloc,
      debtRatio: o.debtRatio,
      files: o.files,
      issues: o.issues.total,
      debtMinutes: o.technicalDebtMinutes,
      hasNewCode: report.measures.newCode !== null,
      hasDependencies: Boolean(report.dependencies),
      hasEnvironment: Boolean(report.environment),
      projectKey: report.project.key,
      projectName: report.project.name,
    };
  }
}
