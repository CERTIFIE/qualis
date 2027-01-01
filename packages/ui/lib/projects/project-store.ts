import path from "node:path";
import { EvidenceFolders } from "./evidence-folders";
import type { EvidenceView } from "./evidence-view";
import type { LoadedReport } from "./loaded-report";
import { ProjectHistory } from "./project-history";
import { ProjectSources } from "./project-sources";
import type { ProjectStoreOptions } from "./project-store-options";
import type { ProjectView } from "./project-view";
import type { RegisteredSolution } from "./registered-solution";
import { ReportCache } from "./report-cache";
import type { Snapshot } from "./snapshot";
import type { SolutionView } from "./solution-view";

/**
 * The analyses of every project ProjectSources finds on disk. Folders are read again on demand, at most once per
 * `ttlMs`.
 */
export class ProjectStore {
  private readonly cache: ReportCache;
  private readonly history: ProjectHistory;
  private readonly sources: ProjectSources;
  private readonly ttlMs: number;
  private snapshot: Snapshot | undefined;
  private scanning: Promise<Snapshot> | undefined;

  constructor(options: ProjectStoreOptions) {
    this.cache = new ReportCache(Math.max(1, options.maxReports ?? 6));
    this.history = new ProjectHistory(this.cache);

    this.sources = new ProjectSources(options.folders, options.root, async (folder) => {
      const latest = await this.history.latest(folder);

      return latest && { key: latest.projectKey, name: latest.projectName };
    });

    this.ttlMs = options.ttlMs ?? 2000;
  }

  /** Number of files parsed so far (for tests and diagnostics). */
  get parseCount(): number {
    return this.cache.parseCount;
  }

  /** Current view of every project, re-read when older than the TTL (or always with `force`). */
  async scan(force = false): Promise<Snapshot> {
    if (!force && this.snapshot && Date.now() - this.snapshot.scannedAt < this.ttlMs) {
      return this.snapshot;
    }

    this.scanning ??= this.read().finally(() => {
      this.scanning = undefined;
    });

    return this.scanning;
  }

  async project(key: string): Promise<ProjectView | undefined> {
    return (await this.scan()).projects.find((p) => p.key === key);
  }

  async solution(id: string): Promise<SolutionView | undefined> {
    return (await this.scan()).solutions.find((s) => s.id === id);
  }

  /** The full report of an analysis (the newest when `id` is omitted). */
  async report(key: string, id?: string): Promise<LoadedReport | undefined> {
    const project = await this.project(key);
    const analysis = project?.analyses.find((a) => id === undefined || a.id === id);

    if (!project || !analysis) {
      return undefined;
    }

    const report = await this.cache.report(analysis.file);

    return report && { project, analysis, report };
  }

  /** The compliance evidence of some projects, newest first; the one whose report cannot be read is left out. */
  async evidence(projects: readonly ProjectView[]): Promise<EvidenceView[]> {
    const views: EvidenceView[] = [];

    for (const project of projects) {
      for (const { id, folder, hasPage, hasPdf } of project.evidence) {
        const report = await this.cache.summary(path.join(folder, EvidenceFolders.REPORT));

        if (report && !("problem" in report)) {
          const { finishedAt, revision, gate } = report;

          views.push({ id, hasPage, hasPdf, project: project.key, name: project.name, finishedAt, revision, gate });
        }
      }
    }

    return views.sort((a, b) => b.finishedAt.localeCompare(a.finishedAt) || a.name.localeCompare(b.name));
  }

  /** The projects whose evidence a solution shows: its own, and its folder when it was analysed as one project too. */
  static evidenceProjects(solution: RegisteredSolution, projects: readonly ProjectView[]): ProjectView[] {
    return projects.filter((p) => solution.projects.includes(p.key) || p.folder === solution.folder);
  }

  private async read(): Promise<Snapshot> {
    const { projects: found, solutions } = await this.sources.read();
    const seen = new Set<string>();
    const projects: ProjectView[] = [];

    for (const project of found) {
      projects.push(await this.history.view(project, seen));
    }

    this.cache.keepOnly(seen);

    projects.sort(
      (a, b) => ProjectStore.latest(b).localeCompare(ProjectStore.latest(a)) || a.name.localeCompare(b.name),
    );

    this.snapshot = {
      projects,
      solutions: solutions.map((s) => ProjectStore.withMembers(s, projects)),
      scannedAt: Date.now(),
    };

    return this.snapshot;
  }

  /** The solution with the date of its latest analysis; its projects are told that they belong to it. */
  private static withMembers(solution: RegisteredSolution, projects: readonly ProjectView[]): SolutionView {
    const members = projects.filter((p) => solution.projects.includes(p.key));

    for (const member of members) {
      member.solution = { id: solution.id, name: solution.name };
    }

    return {
      ...solution,
      latest: members.map(ProjectStore.latest).sort().at(-1) || null,
      evidence: ProjectStore.evidenceProjects(solution, projects).reduce((sum, p) => sum + p.evidence.length, 0),
    };
  }

  /** When the latest analysis of a project finished (ISO); empty when it has none. */
  private static latest(this: void, project: ProjectView): string {
    return project.analyses[0]?.finishedAt ?? "";
  }
}
