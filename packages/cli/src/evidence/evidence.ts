/** What an analysis shows for a kind of requirement. */
export interface Evidence {
  /**
   * `evidence`: the analysis covered it; `partial`: in part, `text` says what is missing; `none`: the analysis has no
   * data. It is about what was looked at, not about the outcome, which `text` gives.
   */
  status: "evidence" | "partial" | "none";
  text: string;
}
