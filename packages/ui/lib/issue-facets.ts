import type { Issue } from "@qualis/schema";
import type { FacetKey, IssueFilters } from "@/types/issue-filters";

/** Filters issues and counts them by facet. */
export class IssueFacets {
  private static readonly VALUE: Readonly<Record<FacetKey, (i: Issue) => string>> = {
    type: (i) => i.type,
    severity: (i) => i.severity,
    rule: (i) => i.ruleId,
    dir: (i) => IssueFacets.directory(i.path),
    file: (i) => i.path,
  };
  private static readonly KEYS: readonly FacetKey[] = ["type", "severity", "rule", "dir", "file"];

  /** Directory used by the issue facet: the first two path segments. */
  static directory(this: void, path: string): string {
    const folders = path.split("/").slice(0, -1);

    return folders.length ? folders.slice(0, 2).join("/") : "(root)";
  }

  /** Whether an issue passes every filter, but the one of the facet `skip`. */
  static matches(issue: Issue, filters: IssueFilters, skip?: FacetKey): boolean {
    if ((filters.onlyNew && !issue.isNew) || !IssueFacets.contains(issue, filters.text.toLowerCase())) {
      return false;
    }

    return IssueFacets.KEYS.every((key) => {
      const values = filters[key];

      return key === skip || !values.length || values.includes(IssueFacets.VALUE[key](issue));
    });
  }

  /** Count per value of a facet among the issues that match every other filter. */
  static counts(issues: readonly Issue[], filters: IssueFilters, key: FacetKey): Map<string, number> {
    const counts = new Map<string, number>();

    for (const issue of issues) {
      if (IssueFacets.matches(issue, filters, key)) {
        const value = IssueFacets.VALUE[key](issue);

        counts.set(value, (counts.get(value) ?? 0) + 1);
      }
    }

    return counts;
  }

  /** Whether the message, the rule or the path of an issue has the text, given in lower case. */
  private static contains(issue: Issue, text: string): boolean {
    return [issue.message, issue.ruleId, issue.path].some((field) => field.toLowerCase().includes(text));
  }
}
