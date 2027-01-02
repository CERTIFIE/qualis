import type { ProjectTag, Ratings } from "@qualis/schema";

/** The latest analysis of a project, as far as its solution needs it. */
export interface MemberLatest {
  finishedAt: string;
  branch: string | null;
  gate: "passed" | "failed";
  ratings: Ratings;
  /** What the project is made of; empty in reports of older versions. */
  tags: readonly ProjectTag[];
  /** Percentage 0-100, null without coverage data. */
  coverage: number | null;
  linesToCover: number | null;
  /** Duplicated lines density, percentage 0-100. */
  duplication: number;
  lines: number;
  ncloc: number;
  issues: number;
  debtMinutes: number;
  debtRatio: number;
}
