import path from "node:path";
import type { Report } from "@qualis/schema";
import { inspectQualis, solutionAnalysis } from "./browse";
import { isSafeKey, Registry, type RegisteredSolution } from "./registry";
import type { Member } from "./solutions";
import { parseReport } from "./validate";
import { latestInFolder, ReportFiles, type ReportSource } from "./project-store/report-files";
import { buildSnapshot } from "./project-store/snapshot";
import { importSolution, rescanSolution } from "./project-store/solution-import";
import type { AnalysisSummary, FolderStatus, ImportResult, ProjectView, Snapshot, SolutionImportResult, SolutionView, UploadPreview } from "./project-store/types";
import { serverMessage } from "../i18n/server-message";

export type * from "./project-store/types";

// The analyses of every registered project. A project's history is the union of
//   <folder>/.qualis/report.json and <folder>/.qualis/history/*.json  (written by `qualis analyze`)
//   <data>/uploads/<key>/*.json                                     (added with "Read analysis")
// deduplicated by analysis id, newest first. Folders are re-read on demand (at most once per `ttlMs`) and parsed
// files are cached by modification time and size; invalid files become diagnostics instead of errors.

/** A project as a member of a solution, for the pure aggregation in solutions.ts. */
export function memberOf(p: ProjectView): Member {
  const a = p.analyses[0];

  return {
    key: p.key,
    name: p.name,
    analyses: p.analyses.length,
    latest: a
      ? { finishedAt: a.finishedAt, branch: a.branch, gate: a.gate, ratings: a.ratings, coverage: a.coverage, linesToCover: a.linesToCover, duplication: a.duplication, lines: a.lines, ncloc: a.ncloc, issues: a.issues, debtMinutes: a.debtMinutes, debtRatio: a.debtRatio }
      : null,
    history: [...p.analyses].reverse().map((x) => ({ date: x.finishedAt, issues: x.issues, failed: x.gate === "failed" })),
  };
}

/** A folder name as a project key: letters, digits, dot, dash and underscore. */
export function keyFromName(name: string): string {
  const key = name.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[^A-Za-z0-9]+/, "").slice(0, 128);

  return key || "project";
}

export interface ProjectStoreOptions {
  dataDir: string;
  /** Minimum time between two scans of the project folders (default 2 s). */
  ttlMs?: number;
  /** Parsed reports kept in memory (default 6). Summaries of all files are always kept. */
  maxReports?: number;
}

/** Implementations the store uses; each one can be replaced, for example in tests. */
export interface ProjectStoreDependencies {
  registry?: Registry;
  files?: ReportSource;
}

export class ProjectStore {
  readonly registry: Registry;
  private readonly ttlMs: number;
  private readonly files: ReportSource;
  private snapshot: Snapshot | undefined;
  private scanning: Promise<Snapshot> | undefined;

  constructor(options: ProjectStoreOptions, dependencies: ProjectStoreDependencies = {}) {
    this.registry = dependencies.registry ?? new Registry(options.dataDir);
    this.ttlMs = options.ttlMs ?? 2000;
    this.files = dependencies.files ?? new ReportFiles(Math.max(1, options.maxReports ?? 6));
  }

  get dataDir(): string {
    return this.registry.dataDir;
  }

  /** Number of files parsed so far (for tests and diagnostics). */
  get parseCount(): number {
    return this.files.parseCount;
  }

  /** Current view of every project, re-read when older than the TTL (or always with `force`). */
  async scan(force = false): Promise<Snapshot> {
    if (!force && this.snapshot && Date.now() - this.snapshot.scannedAt < this.ttlMs) {
      return this.snapshot;
    }

    if (force) {
      this.registry.invalidate();
    }

    if (!this.scanning) {
      this.scanning = this.doScan().finally(() => {
        this.scanning = undefined;
      });
    }

    return this.scanning;
  }

  async project(key: string): Promise<ProjectView | undefined> {
    return (await this.scan()).projects.find((p) => p.key === key);
  }

  /** The full report of an analysis (the newest when `id` is omitted). */
  async report(key: string, id?: string): Promise<{ project: ProjectView; analysis: AnalysisSummary; report: Report } | undefined> {
    const project = await this.project(key);

    if (!project) {
      return undefined;
    }

    const analysis = id ? project.analyses.find((a) => a.id === id) : project.analyses[0];

    if (!analysis) {
      return undefined;
    }

    const report = await this.files.load(analysis.file);

    return report ? { project, analysis, report } : undefined;
  }

  /** What adding this report would do, without saving anything. */
  async preview(text: string): Promise<UploadPreview> {
    const check = parseReport(text);

    if (!check.ok) {
      return { status: "invalid", errors: check.errors };
    }

    const r = check.report;
    const key = r.project.key;

    if (!isSafeKey(key)) {
      return { status: "invalid", errors: [serverMessage("unusableKey", { key })] };
    }

    const meta = { finishedAt: r.analysis.finishedAt, branch: r.analysis.vcs?.branch ?? null, gate: r.qualityGate.status };
    const registered = await this.registry.get(key);

    if (!registered) {
      return { status: "creates", key, name: r.project.name, ...meta };
    }

    const project = await this.project(key);

    if (project?.analyses.some((a) => a.id === r.analysis.id)) {
      return { status: "duplicate", key, name: project.name, ...meta };
    }

    return { status: "adds", key, name: project?.name ?? registered.name, analyses: (project?.analyses.length ?? 0) + 1, ...meta };
  }

  /** Validates and stores an uploaded report, creating the project of its key when needed. */
  async upload(text: string): Promise<UploadPreview> {
    const preview = await this.preview(text);

    if (preview.status === "invalid" || preview.status === "duplicate") {
      return preview;
    }

    const report = (parseReport(text) as { ok: true; report: Report }).report;

    if (preview.status === "creates") {
      await this.registry.add({ key: preview.key, name: report.project.name, folder: null });
    }

    await this.registry.saveUpload(preview.key, report, text);
    await this.scan(true);

    return preview;
  }

  /** The analysis keys and registration state of a candidate project folder (already resolved inside the root). */
  async folderStatus(folder: string): Promise<FolderStatus> {
    const qualis = await inspectQualis(folder);
    const status: FolderStatus = { qualis };
    const imported = await this.registry.byFolder(folder);

    if (imported) {
      status.imported = { key: imported.key, name: imported.name };
    }

    if (!qualis) {
      return status;
    }

    const index = await solutionAnalysis(folder);

    if (index) {
      status.solutionAnalysis = { name: index.name, members: index.members.map((m) => m.path) };
    }

    const latest = await latestInFolder(this.files, folder);

    if (latest) {
      status.latest = { key: latest.projectKey, name: latest.projectName, finishedAt: latest.finishedAt };
    }

    if (imported) {
      return status;
    }

    const key = latest?.projectKey ?? keyFromName(path.basename(folder));
    const same = await this.registry.get(key);

    if (same && !same.folder) {
      const project = await this.project(key);

      status.linkTo = { key, name: project?.name ?? same.name, uploads: project?.uploads ?? 0 };
    } else if (same?.folder) {
      status.conflict = { key, folder: same.folder };
    }

    return status;
  }

  /** Registers a project folder, or links it to the uploaded-only project with the same key. */
  async importFolder(folder: string): Promise<ImportResult> {
    const status = await this.folderStatus(folder);

    if (status.imported) {
      return { status: "already", ...status.imported };
    }

    if (!status.qualis) {
      return { status: "no-qualis" };
    }

    if (status.conflict) {
      return { status: "conflict", ...status.conflict };
    }

    if (status.linkTo) {
      await this.registry.linkFolder(status.linkTo.key, folder);
      await this.scan(true);

      return { status: "linked", key: status.linkTo.key, name: status.linkTo.name };
    }

    const key = status.latest?.key && isSafeKey(status.latest.key) ? status.latest.key : keyFromName(path.basename(folder));
    const name = status.latest?.name ?? path.basename(folder);

    await this.registry.add({ key, name, folder });
    await this.scan(true);

    return { status: "imported", key, name };
  }

  // ------------------------------------------------------------------------------------------- solutions

  async solution(id: string): Promise<SolutionView | undefined> {
    return (await this.scan()).solutions.find((s) => s.id === id);
  }

  /** A solution put together by hand from registered projects (they leave any other solution). */
  async createSolution(name: string, keys: string[]): Promise<RegisteredSolution> {
    const created = await this.registry.addSolution({ name, folder: null, projects: keys });

    await this.scan(true);

    return created;
  }

  /** Import as solution: see importSolution in project-store/solution-import.ts. */
  async importSolution(root: string, input: string, name: string, include?: string[]): Promise<SolutionImportResult> {
    return importSolution(this.solutionContext(), root, input, name, include);
  }

  /** "Look for new projects": imports project folders that appeared below the solution's folder. */
  async rescanSolution(root: string, id: string): Promise<{ status: "ok"; added: number } | { status: "manual" | "not-found" | "missing" }> {
    return rescanSolution(this.solutionContext(), root, id);
  }

  async renameSolution(id: string, name: string): Promise<boolean> {
    const done = await this.registry.renameSolution(id, name);

    if (done) {
      await this.scan(true);
    }

    return done;
  }

  /** Forgets the solution; its projects stay, and no file is touched. */
  async removeSolution(id: string): Promise<boolean> {
    const done = await this.registry.removeSolution(id);

    if (done) {
      await this.scan(true);
    }

    return done;
  }

  async addToSolution(id: string, keys: string[]): Promise<boolean> {
    const done = await this.registry.addToSolution(id, keys);

    if (done) {
      await this.scan(true);
    }

    return done;
  }

  /** Moves a project to a solution, out of its solution (`id` null), or to a new solution (`newName`). */
  async moveProject(key: string, target: { id: string | null } | { newName: string }): Promise<{ status: "ok"; id: string | null } | { status: "not-found" }> {
    if (!(await this.registry.get(key))) {
      return { status: "not-found" };
    }

    if ("newName" in target) {
      const created = await this.registry.addSolution({ name: target.newName, folder: null, projects: [key] });

      await this.scan(true);

      return { status: "ok", id: created.id };
    }

    const done = await this.registry.setProjectSolution(key, target.id);

    if (!done) {
      return { status: "not-found" };
    }

    await this.scan(true);

    return { status: "ok", id: target.id };
  }

  /** Forgets a project and deletes only Qualis' uploaded copies of its analyses. */
  async remove(key: string): Promise<boolean> {
    const removed = await this.registry.remove(key);

    if (removed) {
      await this.scan(true);
    }

    return removed;
  }

  /** Project name and key of a folder's latest analysis (cached by file time and size). */
  async folderProject(folder: string): Promise<{ key: string; name: string } | null> {
    const latest = await latestInFolder(this.files, folder);

    return latest ? { key: latest.projectKey, name: latest.projectName } : null;
  }

  private solutionContext() {
    return { registry: this.registry, importFolder: (folder: string) => this.importFolder(folder), refresh: () => this.scan(true) };
  }

  private async doScan(): Promise<Snapshot> {
    this.snapshot = await buildSnapshot(this.registry, this.files);

    return this.snapshot;
  }
}
