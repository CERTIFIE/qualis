import "server-only";
import { notFound } from "next/navigation";
import type { Report } from "@qualis/schema";
import type { HistoryPoint } from "@/components/HistoryChart";
import { pageAccess } from "./auth/access";
import { store } from "./data";
import type { AnalysisSummary, ProjectView } from "./store";

export type SearchParams = Record<string, string | string[] | undefined>;

export function param(sp: SearchParams, name: string): string | undefined {
  const v = sp[name];
  return Array.isArray(v) ? v[0] : v;
}

export function list(sp: SearchParams, name: string): string[] {
  return (param(sp, name) ?? "").split(",").filter(Boolean);
}

/** URL of a project page; `a` (the analysis) is kept when it is not the latest. */
export function projectHref(slug: string, sub = "", params: Record<string, string | number | null | undefined> = {}): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined && v !== "") qs.set(k, String(v));
  const s = qs.toString();
  return `/p/${encodeURIComponent(slug)}${sub ? `/${sub}` : ""}${s ? `?${s}` : ""}`;
}

export interface LoadedProject {
  project: ProjectView;
  analysis: AnalysisSummary;
  report: Report;
  /** The selected analysis when it is not the latest, for links. */
  analysisParam: string | undefined;
}

export async function loadProject(slug: string, sp: SearchParams): Promise<LoadedProject | { project: ProjectView; empty: true }> {
  const access = await pageAccess(projectHref(slug));
  // Server mode: a project the person may not view is "not found", like one that does not exist.
  if (!access.canView(slug)) notFound();
  const s = store();
  const project = await s.project(slug);
  if (!project) notFound();
  if (!project.analyses.length) return { project, empty: true };
  const requested = param(sp, "a");
  const loaded = await s.report(slug, requested && project.analyses.some((a) => a.id === requested) ? requested : undefined);
  if (!loaded) notFound();
  return { ...loaded, analysisParam: loaded.analysis.id === project.analyses[0]!.id ? undefined : loaded.analysis.id };
}

/** The branches of a project's analyses, each with its latest analysis, most recent first. */
export function branches(project: ProjectView): Array<{ branch: string; latest: AnalysisSummary; analyses: number }> {
  const out = new Map<string, { branch: string; latest: AnalysisSummary; analyses: number }>();
  for (const a of project.analyses) {
    if (!a.branch) continue;
    const b = out.get(a.branch);
    if (b) b.analyses++;
    else out.set(a.branch, { branch: a.branch, latest: a, analyses: 1 });
  }
  return [...out.values()];
}

/**
 * History up to the selected analysis, oldest first. When the project has analyses of several branches, only those of
 * the selected analysis' branch: each branch has its own history (main is not mixed with feature branches).
 */
export function historyPoints(project: ProjectView, current: AnalysisSummary): HistoryPoint[] {
  const sameBranch = branches(project).length > 1;
  return project.analyses
    .filter((a) => a.finishedAt <= current.finishedAt && (!sameBranch || a.branch === current.branch))
    .reverse()
    .map((a) => ({ id: a.id, finishedAt: a.finishedAt, issues: a.issues, coverage: a.coverage, debt: a.debtMinutes, loc: a.ncloc, gate: a.gate }));
}
