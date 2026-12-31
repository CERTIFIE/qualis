/** The facets of the issues screen. */
export type FacetKey = "type" | "severity" | "rule" | "dir" | "file";

/** What the issues screen filters by; an empty facet lets everything through. */
export interface IssueFilters extends Record<FacetKey, string[]> {
  onlyNew: boolean;
  text: string;
}
