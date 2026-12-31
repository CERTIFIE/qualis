"use client";

import type { ThemeChoice } from "@/types/theme-choice";
import { Lines } from "./Lines";
import type { GridSettings } from "./types/grid-settings";

/** Half the width of the column of text in the middle, that no path crosses. */
const TEXT = 285;

/** Whether a computed colour, as `rgb(18, 5, 40)`, is a light one. */
const isLight = (color: string) => Number(/\d+/.exec(color)?.[0]) > 127;

function settings(canvas: HTMLCanvasElement): GridSettings {
  const { clientWidth: width, clientHeight: height } = canvas;
  // The colours of the theme, resolved: the background and, as the colour of the text, the one of the grid.
  const { backgroundColor: fill, color: line } = getComputedStyle(canvas);
  const day = isLight(fill);
  const zoom = Math.max(0.8, height / 742);
  let side = 1;

  return {
    camera: { width, height, zoom, near: 8.35e-4, step: 2.3e-5, column: 0.0547, row: 1, offset: 530 * zoom },
    rows: [-8, 42],
    hues: ["#e8b53f", "#dc6ea8", "#56c4dc", "#6a9cf2", "#9a82ec", "#5fcb93"],
    line,
    lineAlpha: (y) => Math.max(0, Math.min(1, (y / height) * 1.15)) * (day ? 0.2 : 0.15),
    fill,
    depth: (y) => Math.max(0.1, Math.min(1, y / (height * 0.62))),
    size: (scale) => (5 * scale) / 1150 / zoom,
    blur: day ? 0 : 9,
    glow: 1,
    wander: {
      every: 2000,
      runs: 6,
      // From the two sides, in turn.
      seed: () => {
        const part = 0.56 + Math.random() * 0.42;

        side = -side;

        return { x: width * (side > 0 ? part : 1 - part), y: height * (0.55 + Math.random() * 0.4) };
      },
      // Without room at the sides, only under the text.
      isFree: ({ x, y }, row) =>
        row >= 0 &&
        row <= 34 &&
        x > -20 &&
        x < width + 20 &&
        (width < 2 * TEXT + 130 ? y > height * 0.84 : Math.abs(x - width / 2) > TEXT),
    },
  };
}

/** The lines behind the start page: they light up by themselves, and under the mouse. */
export function StartLines({ moves, mode }: ThemeChoice) {
  return (
    <Lines
      settings={settings}
      moves={moves}
      mode={mode}
      className="fixed inset-0 -z-1 block size-full bg-bg text-accent"
    />
  );
}
