import type { GridSettings } from "../../types/grid-settings";

/** Props of Lines. */
export interface LinesProps {
  /** The settings for the size and the colours the canvas has now. */
  settings: (canvas: HTMLCanvasElement) => GridSettings;
  moves: boolean;
  /** Light, dark or as the system: another one draws the lines again. */
  mode: string;
  className: string;
}
