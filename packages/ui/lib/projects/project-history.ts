import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import type { AnalysisSummary } from "./analysis-summary";
import { EvidenceFolders } from "./evidence-folders";
import type { ProjectView } from "./project-view";
import type { RegisteredProject } from "./registered-project";
import type { ReportCache } from "./report-cache";

/**
 * The analyses of a project folder: the union of `.qualis/report.json` and `.qualis/history/*.json` (written by
 * `qualis analyze`), deduplicated by analysis id, newest first. Files that cannot be read become diagnostics.
 */
export class ProjectHistory {
  constructor(private readonly cache: ReportCache) {}

  /** The project with its analyses, read from the folder as it is now; the files read are added to `seen`. */
  async view(project: RegisteredProject, seen: Set<string>): Promise<ProjectView> {
    const diagnostics: ProjectView["diagnostics"] = [];
    const byId = new Map<string, AnalysisSummary>();

    for (const file of await ProjectHistory.files(project.folder)) {
      seen.add(file);
      const content = await this.cache.summary(file);

      if (content && "problem" in content) {
        diagnostics.push({ file, ...content });
      } else if (content && !byId.has(content.id)) {
        // The same analysis is in report.json and in history/: the first one found wins (report.json).
        byId.set(content.id, content);
      }
    }

    const evidence = await EvidenceFolders.list(project.folder);

    // Their reports stay in the cache between two scans.
    for (const { folder } of evidence) {
      seen.add(path.join(folder, EvidenceFolders.REPORT));
    }

    const analyses = [...byId.values()].sort(ProjectHistory.newestFirst);

    return {
      key: project.key,
      name: analyses[0]?.projectName ?? project.name,
      solution: null,
      folder: project.folder,
      analyses,
      evidence,
      diagnostics,
    };
  }

  /** The latest analysis of a folder: report.json, or the newest history file (names sort chronologically). */
  async latest(folder: string): Promise<AnalysisSummary | null> {
    const files = await ProjectHistory.files(folder);
    const isLatest = (file: string) => path.basename(file) === "report.json";
    const history = files.filter((file) => !isLatest(file)).sort();

    for (const file of [...files.filter(isLatest), ...history.reverse()]) {
      const content = await this.cache.summary(file);

      if (content && !("problem" in content)) {
        return content;
      }
    }

    return null;
  }

  private static async files(folder: string): Promise<string[]> {
    const dir = path.join(/*turbopackIgnore: true*/ folder, ".qualis");
    const report = path.join(dir, "report.json");
    const history = path.join(dir, "history");
    // A missing file or folder counts as none.
    const info = await stat(report).catch(() => null);
    const entries = await readdir(history, { withFileTypes: true }).catch(() => []);
    const analyses = entries.filter((e) => e.isFile() && e.name.endsWith(".json"));

    return [...(info?.isFile() ? [report] : []), ...analyses.map((e) => path.join(history, e.name))];
  }

  private static newestFirst(this: void, a: AnalysisSummary, b: AnalysisSummary): number {
    return b.finishedAt.localeCompare(a.finishedAt) || path.basename(a.file).localeCompare(path.basename(b.file));
  }
}
