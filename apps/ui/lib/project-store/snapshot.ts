// Builds the view of every registered project and solution from the registry and the report files.
import { stat } from "node:fs/promises";
import { inspectQualis } from "../browse";
import type { RegisteredProject, Registry } from "../registry";
import type { ReportSource } from "./report-files";
import type { AnalysisSummary, Origin, ProjectView, Snapshot, SolutionView } from "./types";
import { serverMessage } from "../../i18n/server-message";

const byNewest = (a: AnalysisSummary, b: AnalysisSummary) => b.finishedAt.localeCompare(a.finishedAt) || a.fileName.localeCompare(b.fileName);

async function isDirectory(folder: string): Promise<boolean> {
  try {
    return (await stat(folder)).isDirectory();
  } catch {
    return false;
  }
}

async function projectView(p: RegisteredProject, seen: Set<string>, files: ReportSource, registry: Registry): Promise<ProjectView> {
  const view: ProjectView = { key: p.key, name: p.name, solution: null, folder: p.folder, folderState: null, createdAt: p.createdAt, analyses: [], folderAnalyses: 0, uploads: 0, uploadFiles: 0, diagnostics: [] };
  const sources: Array<{ file: string; origin: Origin }> = [];

  if (p.folder) {
    if (!(await isDirectory(p.folder))) {
      view.folderState = "missing";
      view.diagnostics.push({ file: p.folder, message: serverMessage("folderUnreachable") });
    } else {
      const folderFiles = await files.folderFiles(p.folder);

      view.folderState = (await inspectQualis(p.folder)) ? "ok" : "no-qualis";
      sources.push(...folderFiles.map((file) => ({ file, origin: "folder" as const })));
    }
  }

  const uploads = await registry.uploadFiles(p.key);

  view.uploadFiles = uploads.length;
  sources.push(...uploads.map((file) => ({ file, origin: "upload" as const })));

  const byId = new Map<string, AnalysisSummary>();

  for (const s of sources) {
    seen.add(s.file);
    const entry = await files.inspect(s.file);

    if (!entry) {
      continue;
    }

    if (!entry.summary) {
      view.diagnostics.push({ file: s.file, message: entry.error ?? serverMessage("unreadable") });
      continue;
    }

    // The same analysis can be in report.json, in history/ and in uploads: the first one found wins
    // (folder before uploads, report.json before history).
    if (!byId.has(entry.summary.id)) {
      byId.set(entry.summary.id, { ...entry.summary, origin: s.origin });
    }
  }

  view.analyses = [...byId.values()].sort(byNewest);
  view.folderAnalyses = view.analyses.filter((a) => a.origin === "folder").length;
  view.uploads = view.analyses.filter((a) => a.origin === "upload").length;

  if (view.analyses[0]) {
    view.name = view.analyses[0].projectName;
  }

  return view;
}

/** Reads every project and solution of the registry; files no project uses any more are forgotten. */
export async function buildSnapshot(registry: Registry, files: ReportSource): Promise<Snapshot> {
  const seen = new Set<string>();
  const projects: ProjectView[] = [];

  for (const p of await registry.list()) {
    projects.push(await projectView(p, seen, files, registry));
  }

  files.retain(seen);
  projects.sort((a, b) => (b.analyses[0]?.finishedAt ?? "").localeCompare(a.analyses[0]?.finishedAt ?? "") || a.name.localeCompare(b.name));
  const solutions: SolutionView[] = [];

  for (const s of await registry.solutions()) {
    const members = projects.filter((p) => s.projects.includes(p.key));

    for (const m of members) {
      m.solution = { id: s.id, name: s.name };
    }

    solutions.push({ ...s, latest: members.map((m) => m.analyses[0]?.finishedAt ?? "").sort().pop() || null });
  }

  return { dataDir: registry.dataDir, projects, solutions, scannedAt: Date.now() };
}
