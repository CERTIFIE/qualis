/** A change against the previous analysis, as a compact label (`▲ 3`), and whether it is for the better. */
export interface Delta {
  text: string;
  tone: "good" | "bad" | "flat";
}
