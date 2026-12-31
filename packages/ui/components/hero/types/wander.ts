import type { Spot } from "./spot";

/** How paths light up by themselves: how often, from where, and where they may go. */
export interface Wander {
  /** Milliseconds between two of them, about. */
  every: number;
  /** The most edges of one colour. */
  runs: number;
  /** A point of the canvas where a path may start. */
  seed(): { x: number; y: number };
  /** Whether a path may pass here: not behind the text. */
  isFree(spot: Spot, row: number): boolean;
}
