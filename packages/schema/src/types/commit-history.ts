// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
export interface CommitHistory {
  commits: number;
  /**
   * Different author addresses, after `.mailmap`.
   */
  authors: number;
  /**
   * Days with at least one commit, counted for each author.
   */
  authorDays: number;
  firstDay: string;
  lastDay: string;
}
