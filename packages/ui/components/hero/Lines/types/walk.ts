import type { GridNode } from "./grid-node";

/** A path that lights up by itself, one edge at a time. */
export interface Walk extends GridNode {
  hue: number;
  /** Edges left before it changes colour, and before it ends. */
  run: number;
  left: number;
  at: number;
}
