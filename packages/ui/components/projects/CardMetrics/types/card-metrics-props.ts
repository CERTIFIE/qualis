import type { Ratings } from "@qualis/schema";

/** Props of CardMetrics. */
export interface CardMetricsProps {
  /** The measures of a project's analysis, or the ones of a solution. */
  metrics: { coverage: number | null; issues: number; duplication: number | null; ncloc: number };
  ratings: Ratings;
  /** What the coverage ring says when there is a coverage, for screen readers. */
  coverageLabel: string;
}
