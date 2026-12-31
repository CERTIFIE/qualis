"use client";

import type { ThemeChoice } from "@/types/theme-choice";
import { Lines } from "./Lines";
import type { GridSettings } from "./types/grid-settings";

function settings(canvas: HTMLCanvasElement): GridSettings {
  const { clientWidth: width, clientHeight: height } = canvas;

  return {
    camera: { width, height, zoom: 1, near: 1.5e-3, step: 7e-5, column: 0.085, row: 1.25, offset: 566 },
    rows: [-9, 18],
    hues: ["#ffe08a", "#ffb8e0", "#a8f4ff", "#ffffff", "#ffc9a3", "#a6f7cd"],
    line: "#ffffff",
    lineAlpha: () => 0.24,
    fill: getComputedStyle(canvas).backgroundColor,
    depth: () => 1,
    size: () => 4.4,
    blur: 7,
    glow: 2.4,
  };
}

/** The coloured band behind the top of a page; its lines light up only under the mouse. */
export function BandLines({ moves, mode }: ThemeChoice) {
  return (
    <Lines
      settings={settings}
      moves={moves}
      mode={mode}
      className="absolute inset-x-0 top-0 -z-1 block h-[134px] w-full bg-(--band)"
    />
  );
}
