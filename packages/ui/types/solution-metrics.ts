import type { ProjectTag, Ratings } from "@qualis/schema";
import type { GateSummary } from "@/types/gate-summary";

export type RatingKey = keyof Ratings;

/** What the screens show of a solution, from the latest analyses of its projects. */
export interface SolutionMetrics {
  projects: number;
  analysed: number;
  analyses: number;
  issues: number;
  ncloc: number;
  debtMinutes: number;
  coverage: number | null;
  duplication: number | null;
  debtRatio: number | null;
  /** Worst rating of each kind among the analysed projects; null when none is analysed. */
  ratings: Ratings | null;
  /** Names of the projects that have the worst rating of each kind. */
  worstBy: Record<RatingKey, string[]>;
  gate: GateSummary;
  /** What its projects are made of, each tag once. */
  tags: ProjectTag[];
  lowestCoverage: { key: string; name: string; coverage: number } | null;
  /** Lines of code per analysed project, largest first. */
  shares: Array<{ key: string; name: string; ncloc: number }>;
  latest: string | null;
  trend: Array<{ date: string; value: number; failed: boolean }> | null;
}
