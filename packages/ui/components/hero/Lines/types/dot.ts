import type { GridNode } from "./grid-node";

/** A node lit at the end of a line: a ring where the line turned or changed colour, else a point. */
export interface Dot extends GridNode {
  hue: string;
  isRing: boolean;
  at: number;
}
