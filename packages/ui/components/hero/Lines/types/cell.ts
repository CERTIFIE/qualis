import type { GridNode } from "./grid-node";

/** A triangle that glows near the mouse. */
export interface Cell {
  corners: readonly [GridNode, GridNode, GridNode];
  hue: string;
  alpha: number;
  at: number;
}
