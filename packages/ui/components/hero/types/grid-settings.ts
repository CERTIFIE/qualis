import type { Camera } from "./camera";
import type { Wander } from "./wander";

/** What a grid looks like in its place. */
export interface GridSettings {
  camera: Camera;
  /** The first row drawn, and the one after the last. */
  rows: readonly [number, number];
  /** The colours of the lines, in turn. */
  hues: readonly string[];
  /** The colour of the grid at rest, and how strong it is at a height. */
  line: string;
  lineAlpha: (y: number) => number;
  /** The inside of the rings: the colour behind the grid. */
  fill: string;
  /** How strong a lit line is at a height. */
  depth(y: number): number;
  /** The radius of a node. */
  size(scale: number): number;
  blur: number;
  /** How strong the cells near the mouse glow. */
  glow: number;
  /** Without it nothing lights up but under the mouse. */
  wander?: Wander;
}
