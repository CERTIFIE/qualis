// Report files on disk: their summaries, cached by modification time and size, and the parsed reports, of which
// only the most recently used are kept in memory.
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { Report } from "@qualis/schema";
import { parseReport } from "../validate";
import type { AnalysisSummary } from "./types";
import { serverMessage, type ServerMessage } from "../../i18n/server-message";

export interface CachedFile {
  mtimeMs: number;
  size: number;
  summary?: Omit<AnalysisSummary, "origin">;
  error?: ServerMessage;
}

/** Reads report files. The store depends on this interface, so a test or another storage can replace it. */
export interface ReportSource {
  /** Number of files parsed so far (for tests and diagnostics). */
  readonly parseCount: number;
  /** Summary of one file, from the cache when its modification time and size did not change. */
  inspect(file: string): Promise<CachedFile | undefined>;
  /** The full report of a file, from memory when it was used recently. */
  load(file: string): Promise<Report | undefined>;
  /** report.json and history/*.json of a project folder's .qualis directory. */
  folderFiles(folder: string): Promise<string[]>;
  /** Forgets the files that are not in `seen`. */
  retain(seen: Set<string>): void;
}

function summarize(report: Report, file: string): Omit<AnalysisSummary, "origin"> {
  const o = report.measures.overall;

  return {
    id: report.analysis.id,
    file,
    fileName: path.basename(file),
    finishedAt: report.analysis.finishedAt,
    branch: report.analysis.vcs?.branch ?? null,
    revision: report.analysis.vcs?.revision ?? null,
    gate: report.qualityGate.status,
    ratings: o.ratings,
    coverage: o.coverage?.coverage ?? null,
    linesToCover: o.coverage?.linesToCover ?? null,
    duplication: o.duplication.duplicatedLinesDensity,
    lines: o.lines,
    ncloc: o.ncloc,
    debtRatio: o.debtRatio,
    files: o.files,
    issues: o.issues.total,
    debtMinutes: o.technicalDebtMinutes,
    hasSources: report.files.some((f) => typeof f.source === "string"),
    hasNewCode: report.measures.newCode !== null,
    projectKey: report.project.key,
    projectName: report.project.name,
  };
}

export class ReportFiles implements ReportSource {
  private readonly files = new Map<string, CachedFile>();
  /** Parsed reports, least recently used first. */
  private readonly reports = new Map<string, Report>();
  parseCount = 0;

  constructor(private readonly maxReports: number) {}

  async folderFiles(folder: string): Promise<string[]> {
    const dir = path.join(/*turbopackIgnore: true*/ folder, ".qualis");
    const out: string[] = [];

    try {
      if ((await stat(path.join(dir, "report.json"))).isFile()) {
        out.push(path.join(dir, "report.json"));
      }
    } catch {
      // no latest report
    }

    try {
      const history = path.join(dir, "history");

      for (const e of await readdir(history, { withFileTypes: true })) {
        if (e.isFile() && e.name.endsWith(".json")) {
          out.push(path.join(history, e.name));
        }
      }
    } catch {
      // no history
    }

    return out;
  }

  async load(file: string): Promise<Report | undefined> {
    const cached = this.reports.get(file);

    if (cached) {
      this.remember(file, cached);

      return cached;
    }

    const result = await this.readReport(file);

    if (!result.ok) {
      return undefined;
    }

    this.remember(file, result.report);

    return result.report;
  }

  async inspect(file: string): Promise<CachedFile | undefined> {
    let info;

    try {
      info = await stat(file);
    } catch {
      return undefined;
    }

    if (!info.isFile()) {
      return undefined;
    }

    const cached = this.files.get(file);

    if (cached && cached.mtimeMs === info.mtimeMs && cached.size === info.size) {
      return cached;
    }

    this.reports.delete(file);
    const result = await this.readReport(file);
    const entry: CachedFile = { mtimeMs: info.mtimeMs, size: info.size };

    if (result.ok) {
      entry.summary = summarize(result.report, file);
      this.remember(file, result.report);
    } else {
      entry.error = result.error;
    }

    this.files.set(file, entry);

    return entry;
  }

  retain(seen: Set<string>): void {
    for (const file of [...this.files.keys()]) {
      if (!seen.has(file)) {
        this.files.delete(file);
        this.reports.delete(file);
      }
    }
  }

  private remember(file: string, report: Report): void {
    this.reports.delete(file);
    this.reports.set(file, report);

    while (this.reports.size > this.maxReports) {
      this.reports.delete(this.reports.keys().next().value as string);
    }
  }

  private async readReport(file: string): Promise<{ ok: true; report: Report } | { ok: false; error: ServerMessage }> {
    let text: string;

    try {
      text = await readFile(file, "utf8");
    } catch (error) {
      return { ok: false, error: serverMessage("unreadableFile", { detail: (error as Error).message }) };
    }

    this.parseCount++;
    const check = parseReport(text);

    return check.ok ? { ok: true, report: check.report } : { ok: false, error: serverMessage("invalidReport", undefined, check.errors) };
  }
}

/** The latest analysis of a folder: report.json, or the newest history file (names sort chronologically). */
export async function latestInFolder(files: ReportSource, folder: string): Promise<AnalysisSummary | undefined> {
  const all = await files.folderFiles(folder);
  const report = all.find((f) => path.basename(f) === "report.json");
  const history = all.filter((f) => f !== report).sort().reverse();

  for (const file of [...(report ? [report] : []), ...history]) {
    const entry = await files.inspect(file);

    if (entry?.summary) {
      return { ...entry.summary, origin: "folder" };
    }
  }

  return undefined;
}
