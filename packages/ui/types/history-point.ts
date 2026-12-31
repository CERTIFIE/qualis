/** An analysis in the Activity chart. */
export interface HistoryPoint {
  id: string;
  finishedAt: string;
  issues: number;
  coverage: number | null;
  debt: number;
  loc: number;
  gate: "passed" | "failed";
}
