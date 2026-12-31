import type { Issue, NewCodeMeasures, OverallMeasures, Report } from "@qualis/schema";
import type { HistoryPoint } from "@/types/history-point";
import type { OverviewQuery } from "@/types/overview-query";
import { ProjectLinks } from "./project-links";
import type { TrendPoint } from "@/types/trend-point";

/** What the Overview of an analysis shows: the scope chosen, its measures and issues, and the links that leave it. */
export class OverviewView {
  readonly report: Report;
  /** Oldest first; the last point is this analysis. */
  readonly history: readonly HistoryPoint[];
  readonly query: OverviewQuery;
  /** New code is shown, instead of all of it. */
  readonly isNew: boolean;
  private readonly project: string;

  constructor(project: string, report: Report, history: readonly HistoryPoint[], query: OverviewQuery) {
    this.project = project;
    this.report = report;
    this.history = history;
    this.query = query;
    this.isNew = OverviewView.showsNewCode(query.scope, report);
  }

  /** The scope of the address; without one, new code when the analysis has it. */
  private static showsNewCode(scope: string | undefined, report: Report): boolean {
    return scope === "new" || (scope !== "overall" && report.measures.newCode !== null);
  }

  get overall(): OverallMeasures {
    return this.report.measures.overall;
  }

  /** The measures of the new code, when it is what is shown and the analysis has it. */
  get newCode(): NewCodeMeasures | null {
    return this.isNew ? this.report.measures.newCode : null;
  }

  /** The measures of the scope shown. */
  get measures(): NewCodeMeasures | OverallMeasures {
    return this.newCode ?? this.overall;
  }

  /** The issues of the scope shown. */
  get issues(): Issue[] {
    return this.isNew ? this.report.issues.filter((i) => i.isNew) : this.report.issues;
  }

  /** The analysis before this one. */
  get previous(): HistoryPoint | undefined {
    return this.history.at(-2);
  }

  /** The coverage the quality gate asks for in this scope, or else in any scope; null when it does not. */
  get coverageTarget(): number | null {
    const conditions = this.report.qualityGate.conditions.filter((c) => c.metric === "coverage");
    const condition = conditions.find((c) => (c.scope === "new") === this.isNew) ?? conditions[0];

    return typeof condition?.threshold === "number" ? condition.threshold : null;
  }

  /** The history of a count, for a trend chart. */
  trend(metric: "issues" | "loc"): TrendPoint[] {
    return this.history.map((h) => ({ date: h.finishedAt, value: h[metric] }));
  }

  /** This page with other parameters. */
  self(changes: Partial<OverviewQuery>): string {
    return ProjectLinks.to(this.project, "", { ...this.query, ...changes });
  }

  /** The issues of the scope shown, of one type or of all. */
  issuesLink(type?: string): string {
    return ProjectLinks.to(this.project, "issues", { a: this.query.a, type, new: this.isNew ? 1 : null });
  }

  fileLink(path: string, line: number): string {
    return ProjectLinks.to(this.project, "file", { a: this.query.a, path, line });
  }

  codeLink(): string {
    return ProjectLinks.to(this.project, "code", { a: this.query.a });
  }
}
