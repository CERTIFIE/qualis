import type { Issue, Report } from "@qualis/schema";
import type { ActiveFilter } from "@/types/active-filter";
import type { FacetValues } from "@/types/facet-values";
import type { I18n } from "./i18n/i18n";
import { IssueFacets } from "./issue-facets";
import type { FacetKey, IssueFilters } from "@/types/issue-filters";
import { IssueOrder, type IssueSort } from "./issue-order";
import type { LoadedProject } from "@/types/loaded-project";
import { PageQuery, type SearchParams } from "./page-query";
import { ProjectLinks } from "./project-links";
import { Vocabulary } from "./vocabulary";

/** What the issues screen shows: the filters of the address, the issues that pass them, and the links that change them. */
export class IssuesView {
  /** Issues shown at first, and added by each "Show more". */
  static readonly PAGE = 40;
  private static readonly FACETS: readonly FacetKey[] = ["type", "severity", "rule", "dir", "file"];
  /** The parameters that links to this screen keep. */
  private static readonly KEPT = [...IssuesView.FACETS, "new", "q", "sort", "rq", "fq"] as const;

  readonly report: Report;
  readonly filters: IssueFilters;
  readonly sort: IssueSort;
  /** How many issues are shown at most. */
  readonly limit: number;
  /** The issues that pass the filters, in order. */
  readonly issues: readonly Issue[];
  private readonly project: string;
  private readonly analysis: string | undefined;
  private readonly query: SearchParams;

  constructor({ project, report, analysisParam }: LoadedProject, query: SearchParams) {
    this.project = project.key;
    this.analysis = analysisParam;
    this.report = report;
    this.query = query;

    this.filters = {
      type: PageQuery.list(query, "type"),
      severity: PageQuery.list(query, "severity"),
      rule: PageQuery.list(query, "rule"),
      dir: PageQuery.list(query, "dir"),
      file: PageQuery.list(query, "file"),
      onlyNew: this.hasNewCode && PageQuery.value(query, "new") === "1",
      text: PageQuery.value(query, "q") ?? "",
    };

    const sort = PageQuery.value(query, "sort");

    this.sort = sort === "severity" || sort === "effort" ? sort : "file";
    this.limit = Math.max(IssuesView.PAGE, Number(PageQuery.value(query, "n")) || 0);

    this.issues = IssueOrder.sort(
      report.issues.filter((i) => IssueFacets.matches(i, this.filters)),
      this.sort,
    );
  }

  get hasNewCode(): boolean {
    return this.report.measures.newCode !== null;
  }

  /** The issues shown, those of a file together. */
  get byFile(): Array<{ path: string; issues: Issue[]; total: number }> {
    const groups = Map.groupBy(this.issues.slice(0, this.limit), (i) => i.path);

    return [...groups].map(([path, issues]) => ({
      path,
      issues,
      total: this.issues.filter((i) => i.path === path).length,
    }));
  }

  /** The filters in use, facet by facet, then the others. */
  active(i18n: I18n): ActiveFilter[] {
    const { filters } = this;

    const active = IssuesView.FACETS.flatMap((facet) =>
      filters[facet].map((value) => ({
        label: IssuesView.labelOf(facet, value, i18n),
        href: this.toggleLink(facet, value),
      })),
    );

    if (filters.onlyNew) {
      active.push({ label: i18n.t("term.newCode"), href: this.self({ new: null }) });
    }

    if (filters.text) {
      active.push({ label: `“${filters.text}”`, href: this.self({ q: null }) });
    }

    return active;
  }

  /** How many issues each value of a facet would show. */
  counts(facet: FacetKey): Map<string, number> {
    return IssueFacets.counts(this.report.issues, this.filters, facet);
  }

  /** The values of a facet with most issues, among those that match its search; the ones selected are always there. */
  values(facet: FacetKey, limit: number, search: "rq" | "fq"): FacetValues {
    const text = (PageQuery.value(this.query, search) ?? "").toLowerCase();
    const found = IssuesView.byCount(this.counts(facet)).filter((value) =>
      [value, facet === "rule" ? this.ruleName(value) : undefined].some((name) => name?.toLowerCase().includes(text)),
    );
    const values = new Set([...found.slice(0, limit), ...this.filters[facet]]);

    return { values: [...values], more: Math.max(0, found.length - limit) };
  }

  /** The directories, the ones with most issues first. */
  directories(): string[] {
    return IssuesView.byCount(this.counts("dir"));
  }

  ruleName(id: string): string | undefined {
    return this.report.rules.find((r) => r.id === id)?.name;
  }

  /** This screen with some parameters changed; the page starts over. */
  self(changes: Record<string, string | null>): string {
    const kept: Record<string, string | undefined> = { a: this.analysis };

    for (const name of IssuesView.KEPT) {
      kept[name] = PageQuery.value(this.query, name);
    }

    return ProjectLinks.to(this.project, "issues", { ...kept, ...changes });
  }

  /** This screen with a value of a facet selected, or not any more. */
  toggleLink(facet: FacetKey, value: string): string {
    const selected = this.filters[facet];
    const values = selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value];

    return this.self({ [facet]: PageQuery.listValue(values) });
  }

  /** This screen without filters, in the default order or in the one chosen. */
  unfilteredLink({ keepSort }: { keepSort: boolean }): string {
    const sort = keepSort ? PageQuery.value(this.query, "sort") : null;

    return ProjectLinks.to(this.project, "issues", { a: this.analysis, sort });
  }

  /** The issue whose details are beside the list. */
  get selected(): Issue | undefined {
    const id = PageQuery.value(this.query, "issue");

    return this.report.issues.find((i) => i.id === id);
  }

  /** This screen, as far down as it is, with the details of an issue beside the list. */
  besideLink({ id }: Issue): string {
    return this.self({ issue: id, n: this.more });
  }

  /** This screen without the details of an issue. */
  closeLink(): string {
    return this.self({ n: this.more });
  }

  private get more(): string | null {
    return this.limit > IssuesView.PAGE ? String(this.limit) : null;
  }

  /** The file of an issue with the issue selected. */
  issueLink({ path, id }: Issue): string {
    return ProjectLinks.to(this.project, "file", { a: this.analysis, path, issue: id, from: "issues" });
  }

  fileLink(path: string): string {
    return ProjectLinks.to(this.project, "file", { a: this.analysis, path, from: "issues" });
  }

  ruleLink(id: string): string {
    return ProjectLinks.to(this.project, `rules/${encodeURIComponent(id)}`, { a: this.analysis });
  }

  private static byCount(counts: Map<string, number>): string[] {
    return [...counts].sort((a, b) => b[1] - a[1]).map(([value]) => value);
  }

  /** What a value of a facet is called; a file by its name alone. */
  private static labelOf(facet: FacetKey, value: string, { t }: I18n): string {
    const type = Vocabulary.ISSUE_TYPES.find((name) => name === value);
    const severity = Vocabulary.SEVERITIES.find((name) => name === value);

    if (facet === "type" && type) {
      return t(`type.${type}.label`);
    }

    if (facet === "severity" && severity) {
      return t(`severity.${severity}`);
    }

    return facet === "file" ? (value.split("/").at(-1) ?? value) : value;
  }
}
