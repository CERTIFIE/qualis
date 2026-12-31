import "server-only";
import { notFound } from "next/navigation";
import type { HistoryPoint } from "@/types/history-point";
import type { LoadedProject } from "@/types/loaded-project";
import { DocsData } from "./docs-data";
import { CurrentI18n } from "./i18n/current-i18n";
import { PageQuery, type SearchParams } from "./page-query";
import type { AnalysisSummary } from "./projects/analysis-summary";
import type { ProjectView } from "./projects/project-view";
import { Workspace } from "./workspace";

/** Finds the project and the analysis that the address of a page names. */
export class ProjectLoader {
  /**
   * The project with the selected analysis, its rules in the language of the page, or alone when no analysis can be
   * read; an unknown project is a 404 page.
   */
  static async load(slug: string, query: SearchParams): Promise<LoadedProject | { project: ProjectView; empty: true }> {
    const store = Workspace.store();
    const project = await store.project(slug);

    if (!project) {
      notFound();
    }

    const [latest] = project.analyses;

    if (!latest) {
      return { project, empty: true };
    }

    const requested = PageQuery.value(query, "a");
    const loaded = await store.report(slug, project.analyses.find((a) => a.id === requested)?.id);

    if (!loaded) {
      notFound();
    }

    const { language } = await CurrentI18n.read();
    const translations = await DocsData.rules(language);
    const report = { ...loaded.report, rules: loaded.report.rules.map((rule) => translations.of(rule)) };

    return { ...loaded, report, analysisParam: loaded.analysis.id === latest.id ? undefined : loaded.analysis.id };
  }

  /** History up to the selected analysis, oldest first. */
  static history(project: ProjectView, current: AnalysisSummary): HistoryPoint[] {
    return project.analyses
      .filter((a) => a.finishedAt <= current.finishedAt)
      .reverse()
      .map((a) => ({
        id: a.id,
        finishedAt: a.finishedAt,
        issues: a.issues,
        coverage: a.coverage,
        debt: a.debtMinutes,
        loc: a.ncloc,
        gate: a.gate,
      }));
  }
}
