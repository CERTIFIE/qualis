// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GridPainter } from "../components/hero/Lines/lib/grid-painter.ts";
import { LitGrid } from "../components/hero/Lines/lib/lit-grid.ts";
import { Perspective } from "../components/hero/Lines/lib/perspective.ts";
import type { GridSettings } from "../components/hero/types/grid-settings.ts";

const camera = { width: 900, height: 134, zoom: 1, near: 1.5e-3, step: 7e-5, column: 0.085, row: 1.25, offset: 566 };
const settings: GridSettings = {
  camera,
  rows: [-9, 18],
  hues: ["red", "green", "blue"],
  line: "white",
  lineAlpha: () => 0.2,
  fill: "black",
  depth: () => 1,
  size: () => 4,
  blur: 0,
  glow: 1,
};
const wander = { every: 1000, runs: 4, seed: () => ({ x: 450, y: 60 }), isFree: () => true };

/** The colours of the lines drawn, among the calls of the canvas. */
let strokes: string[];
let frame: ((now: number) => void) | null;
let now: number;

/** A canvas that only remembers its lines: jsdom draws nothing. */
function context(): CanvasRenderingContext2D {
  const target: Record<string, unknown> = {
    stroke: () => {
      strokes.push(String(target["strokeStyle"]));
    },
  };

  return new Proxy(target, { get: (t, name) => t[String(name)] ?? (() => {}) }) as unknown as CanvasRenderingContext2D;
}

/** Runs the next frame, some milliseconds later; false when none was asked for. */
function next(ms: number): boolean {
  const run = frame;

  frame = null;
  now += ms;
  strokes = [];
  run?.(now);

  return run !== null;
}

function grid(changes: Partial<GridSettings> = {}): LitGrid {
  const chosen = { ...settings, ...changes };
  const painter = GridPainter.of(document.createElement("canvas"), chosen);

  if (!painter) {
    throw new Error("No painter");
  }

  strokes = [];

  return new LitGrid(painter, chosen);
}

const lit = () => strokes.filter((color) => settings.hues.includes(color)).length;

beforeEach(() => {
  strokes = [];
  frame = null;
  now = 10_000;
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(context);
  vi.spyOn(performance, "now").mockImplementation(() => now);

  vi.stubGlobal("requestAnimationFrame", (run: (now: number) => void) => {
    frame = run;

    return 1;
  });

  vi.stubGlobal("cancelAnimationFrame", () => {
    frame = null;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the perspective of the grid", () => {
  it("finds the node nearest to a point", () => {
    const perspective = new Perspective(camera);

    for (const node of [
      { c: 0, r: 0 },
      { c: -3, r: 5 },
      { c: 4, r: 10 },
    ]) {
      const { x, y } = perspective.spot(node);

      expect(perspective.nodeAt(x + 2, y - 2)).toEqual(node);
    }
  });
});

describe("the lines of the band", () => {
  it("light up where the mouse passes, then fade and stop", () => {
    const lines = grid();

    lines.start();
    next(16);
    expect(lit()).toBe(0);
    expect(next(16)).toBe(false);

    lines.draw(200, 60);
    lines.draw(600, 90);
    next(500);
    expect(lit()).toBeGreaterThan(3);

    next(4000);
    expect(lit()).toBe(0);
    expect(next(16)).toBe(false);
  });

  it("start elsewhere once the mouse left", () => {
    const lines = grid();

    lines.draw(200, 60);
    lines.lift();
    lines.draw(700, 60);
    next(500);

    expect(lit()).toBeLessThanOrEqual(2);
  });

  it("stop with the page", () => {
    const lines = grid();

    lines.draw(200, 60);
    lines.stop();

    expect(next(16)).toBe(false);
  });
});

describe("the lines of the start page", () => {
  it("light up by themselves, again and again", () => {
    const lines = grid({ wander });

    lines.start();
    next(16);

    for (let i = 0; i < 10; i++) {
      expect(next(100)).toBe(true);
    }

    expect(lit()).toBeGreaterThan(2);
  });

  it("stay where the text leaves room", () => {
    const lines = grid({ wander: { ...wander, isFree: () => false } });

    lines.start();
    next(16);
    next(500);

    expect(lit()).toBe(0);
  });

  it("are drawn once and stay, when nothing may move", () => {
    const lines = grid({ wander });

    lines.freeze();

    expect(lit()).toBeGreaterThan(2);
    expect(next(16)).toBe(false);
  });
});

describe("a canvas without a size", () => {
  it("is not drawn", () => {
    expect(
      GridPainter.of(document.createElement("canvas"), { ...settings, camera: { ...camera, width: 0 } }),
    ).toBeNull();
  });
});
