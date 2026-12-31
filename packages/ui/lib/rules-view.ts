import type { ActiveRule, IssueType, Report } from "@qualis/schema";
import type { LoadedProject } from "@/types/loaded-project";
import { PageQuery, type SearchParams } from "./page-query";
import { ProjectLinks } from "./project-links";

/** What the rules screen shows: the filters of the address, the rules that pass them, and the links that change them. */
export class RulesView {
  /** The plugin chosen; empty for all. */
  readonly plugin: string;
  /** The type of issue chosen; empty for all. */
  readonly type: string;
  readonly onlyWithIssues: boolean;
  /** The rules that pass the filters, the ones with most issues first. */
  readonly rules: readonly ActiveRule[];
  private readonly report: Report;
  private readonly issues = new Map<string, number>();
  private readonly project: string;
  private readonly analysis: string | undefined;
  private readonly text: string | undefined;

  constructor({ project, report, analysisParam }: LoadedProject, query: SearchParams) {
    this.project = project.key;
    this.analysis = analysisParam;
    this.report = report;
    this.plugin = PageQuery.value(query, "plugin") ?? "";
    this.type = PageQuery.value(query, "type") ?? "";
    this.onlyWithIssues = PageQuery.value(query, "with") === "1";
    this.text = PageQuery.value(query, "q");

    for (const { ruleId } of report.issues) {
      this.issues.set(ruleId, this.issuesOf(ruleId) + 1);
    }

    this.rules = report.rules
      .filter((r) => this.matches(r))
      .sort((a, b) => this.issuesOf(b.id) - this.issuesOf(a.id) || a.id.localeCompare(b.id));
  }

  /** The plugins of the rules, each with how many it has. */
  get plugins(): Array<{ id: string; rules: number }> {
    const ids = new Set(this.report.rules.map((r) => r.plugin));

    return [...ids].map((id) => ({ id, rules: this.report.rules.filter((r) => r.plugin === id).length }));
  }

  /** How many issues a rule found. */
  issuesOf(id: string): number {
    return this.issues.get(id) ?? 0;
  }

  ruleLink(id: string): string {
    return ProjectLinks.to(this.project, `rules/${encodeURIComponent(id)}`, { a: this.analysis });
  }

  /** This screen with some filters changed. */
  self(changes: { plugin?: string | null; type?: IssueType | null; with?: "1" | null }): string {
    return ProjectLinks.to(this.project, "rules", {
      a: this.analysis,
      plugin: this.plugin,
      type: this.type,
      with: this.onlyWithIssues ? "1" : null,
      q: this.text,
      ...changes,
    });
  }

  private matches({ id, name, plugin, type }: ActiveRule): boolean {
    const text = (this.text ?? "").toLowerCase();

    return (
      (!this.plugin || plugin === this.plugin) &&
      (!this.type || type === this.type) &&
      (!this.onlyWithIssues || this.issues.has(id)) &&
      [id, name].some((field) => field.toLowerCase().includes(text))
    );
  }
}
