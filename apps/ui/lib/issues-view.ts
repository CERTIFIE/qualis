// State of the issues page derived from the search params: filters, sort, facet counts, chips and links.
import type { Issue, IssueType, Report, Severity } from "@qualis/schema";
import { facetCounts, matches, sortIssues, type FacetKey, type IssueFilters, type IssueSort } from "@/lib/derive";
import { list, param, projectHref, type SearchParams } from "@/lib/project";
import type { Translator } from "@/i18n/translator";
import { ISSUE_TYPES, SEVERITIES } from "@/lib/vocab";

export const ISSUES_PAGE = 40;

const KEEP = ["a", "type", "severity", "rule", "dir", "file", "new", "q", "sort", "rq", "fq"] as const;

export type FacetCounts = Record<FacetKey, Map<string, number>>;

export interface IssuesView {
  slug: string;
  report: Report;
  analysisParam: string | undefined;
  hasNewCode: boolean;
  filters: IssueFilters;
  sort: IssueSort;
  /** Number of issues shown. */
  shown: number;
  /** The search params kept by the links of the page. */
  current: Record<string, string | undefined>;
  all: Issue[];
  filtered: Issue[];
  /** The issues shown, sorted. */
  page: Issue[];
  effort: number;
  counts: FacetCounts;
  ruleName: Map<string, string>;
  rules: { keys: string[]; more: number };
  files: { keys: string[]; more: number };
  chips: Array<{ label: string; href: string }>;
  /** Same page with other search params. */
  href: (patch: Record<string, string | null>) => string;
  /** Same page with a facet value added or removed. */
  toggle: (key: FacetKey, value: string) => string;
  fileHref: (i: Issue) => string;
}

/** The `n` keys with the most issues that match `filter`, plus the selected ones. */
function top(m: Map<string, number>, selected: string[], filter: string, n: number, name?: (k: string) => string) {
  const t = filter.toLowerCase();
  const entries = [...m.entries()].filter(([k]) => !t || k.toLowerCase().includes(t) || (name?.(k) ?? "").toLowerCase().includes(t)).sort((a, b) => b[1] - a[1]);
  const keys = entries.slice(0, n).map(([k]) => k);

  for (const s of selected) {
    if (!keys.includes(s)) {
      keys.push(s);
    }
  }

  return { keys, more: Math.max(0, entries.length - n) };
}

function filtersOf(sp: SearchParams, hasNewCode: boolean): IssueFilters {
  return {
    type: list(sp, "type"),
    severity: list(sp, "severity"),
    rule: list(sp, "rule"),
    dir: list(sp, "dir"),
    file: list(sp, "file"),
    onlyNew: hasNewCode && param(sp, "new") === "1",
    text: param(sp, "q") ?? "",
  };
}

/** The label of a filter value: the name of a type or severity, the name of a file, else the value itself. */
function chipLabel(key: FacetKey, v: string, t: Translator): string {
  if (key === "type" && ISSUE_TYPES.includes(v as IssueType)) {
    return t(`vocab.type.${v as IssueType}.label`);
  }

  if (key === "severity" && SEVERITIES.includes(v as Severity)) {
    return t(`vocab.severity.${v as Severity}`);
  }

  return key === "file" ? v.split("/").pop()! : v;
}

function chipsOf(f: IssueFilters, href: IssuesView["href"], toggle: IssuesView["toggle"], t: Translator): IssuesView["chips"] {
  const chips: IssuesView["chips"] = [];

  for (const key of ["type", "severity", "rule", "dir", "file"] as FacetKey[]) {
    for (const v of f[key]) {
      chips.push({ label: chipLabel(key, v, t), href: toggle(key, v) });
    }
  }

  if (f.onlyNew) {
    chips.push({ label: t("issues.newCode"), href: href({ new: null }) });
  }

  if (f.text) {
    chips.push({ label: `“${f.text}”`, href: href({ q: null }) });
  }

  return chips;
}

export function issuesView(slug: string, sp: SearchParams, report: Report, analysisParam: string | undefined, t: Translator): IssuesView {
  const hasNewCode = report.measures.newCode !== null;
  const f = filtersOf(sp, hasNewCode);
  const sortParam = param(sp, "sort");
  const sort: IssueSort = sortParam === "severity" || sortParam === "effort" ? sortParam : "file";
  const shown = Math.max(ISSUES_PAGE, Number(param(sp, "n")) || ISSUES_PAGE);
  const current: Record<string, string | undefined> = Object.fromEntries(KEEP.map((k) => [k, param(sp, k)]));

  if (analysisParam) {
    current.a = analysisParam;
  }

  const href = (patch: Record<string, string | null>) => {
    const next: Record<string, string | null | undefined> = { ...current, ...patch };

    if (!("n" in patch)) {
      delete next.n;
    }

    return projectHref(slug, "issues", next);
  };
  const toggle = (key: FacetKey, value: string) => {
    const values = f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value];

    return href({ [key]: values.length ? values.join(",") : null });
  };

  const all = report.issues;
  const filtered = all.filter((i) => matches(i, f));
  const counts: FacetCounts = {
    type: facetCounts(all, f, "type"),
    severity: facetCounts(all, f, "severity"),
    rule: facetCounts(all, f, "rule"),
    dir: facetCounts(all, f, "dir"),
    file: facetCounts(all, f, "file"),
  };
  const ruleName = new Map(report.rules.map((r) => [r.id, r.name]));

  return {
    slug,
    report,
    analysisParam,
    hasNewCode,
    filters: f,
    sort,
    shown,
    current,
    all,
    filtered,
    page: sortIssues(filtered, sort).slice(0, shown),
    effort: filtered.reduce((a, i) => a + i.effortMinutes, 0),
    counts,
    ruleName,
    rules: top(counts.rule, f.rule, param(sp, "rq") ?? "", 8, (k) => ruleName.get(k) ?? ""),
    files: top(counts.file, f.file, param(sp, "fq") ?? "", 6),
    chips: chipsOf(f, href, toggle, t),
    href,
    toggle,
    fileHref: (i: Issue) => projectHref(slug, "file", { a: analysisParam, path: i.path, issue: i.id, from: "issues" }),
  };
}
