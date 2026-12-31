/** Where the grid is seen from: how a column and a row become a point of the canvas. */
export interface Camera {
  width: number;
  height: number;
  zoom: number;
  /** How far the first row is, and how much farther each row takes away. */
  near: number;
  step: number;
  /** The size of a column and of a row, and how much of the top is cut. */
  column: number;
  row: number;
  offset: number;
}
