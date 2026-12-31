import { useEffect, type RefObject } from "react";
import type { LinesProps } from "../types/lines-props";
import { GridPainter } from "./grid-painter";
import { LitGrid } from "./lit-grid";

/** Draws the grid in the canvas, again at each new size or theme, and lets the mouse draw on it. */
export function useLitGrid(
  canvas: RefObject<HTMLCanvasElement | null>,
  { settings, moves, mode }: Omit<LinesProps, "className">,
): void {
  useEffect(() => {
    const { current: element } = canvas;

    if (!element) {
      return undefined;
    }

    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const dark = matchMedia("(prefers-color-scheme: dark)");
    const listeners = new AbortController();
    const { signal } = listeners;
    let grid: LitGrid | null = null;

    const restart = () => {
      const chosen = settings(element);
      const painter = GridPainter.of(element, chosen);

      grid?.stop();
      grid = painter && new LitGrid(painter, chosen);

      if (moves && !still.matches) {
        grid?.start();
      } else {
        grid?.freeze();
      }
    };
    const follow = (event: PointerEvent) => grid?.follow(event, element.getBoundingClientRect());
    // It also calls once when it starts.
    const sizes = new ResizeObserver(restart);

    sizes.observe(element);
    dark.addEventListener("change", restart, { signal });
    still.addEventListener("change", restart, { signal });

    if (moves) {
      // On the window: what the reader points at is over the canvas.
      globalThis.addEventListener("pointermove", (event) => still.matches || follow(event), { signal, passive: true });
    }

    return () => {
      listeners.abort();
      sizes.disconnect();
      grid?.stop();
    };
  }, [canvas, settings, moves, mode]);
}
