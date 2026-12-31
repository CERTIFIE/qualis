import type { GridNode } from "./grid-node";

/** A line lit between two nodes. */
export interface Edge {
  from: GridNode;
  to: GridNode;
  hue: string;
  /** When it starts, and how long it takes to reach the other node, in milliseconds. */
  at: number;
  grow: number;
}
