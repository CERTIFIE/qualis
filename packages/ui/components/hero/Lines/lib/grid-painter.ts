import type { Cell } from "../types/cell";
import type { Dot } from "../types/dot";
import type { Edge } from "../types/edge";
import type { GridSettings } from "../../types/grid-settings";
import { Perspective } from "./perspective";

/** Draws the grid at rest once, and over it what is lit at a moment. */
export class GridPainter {
  /** A line stays lit, then fades; in milliseconds. */
  static readonly HOLD = 1100;
  static readonly FADE = 1900;
  /** A cell glows for less. */
  static readonly GLOW = 1250;
  /** From a node, the edges that no other node draws. */
  private static readonly OWN_EDGES = [
    [0, -2],
    [1, -1],
    [-1, -1],
  ] as const;
  readonly perspective: Perspective;
  private readonly canvas: HTMLCanvasElement;
  private readonly context: CanvasRenderingContext2D;
  private readonly settings: GridSettings;
  private readonly rest: HTMLCanvasElement;
  private readonly ratio: number;

  private constructor(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D, settings: GridSettings) {
    const { width, height } = settings.camera;

    this.canvas = canvas;
    this.context = context;
    this.settings = settings;
    this.ratio = Math.min(2, devicePixelRatio || 1);
    this.perspective = new Perspective(settings.camera);
    this.rest = document.createElement("canvas");

    for (const target of [canvas, this.rest]) {
      target.width = width * this.ratio;
      target.height = height * this.ratio;
    }

    this.drawRest();
  }

  /** Null where the browser cannot draw, or while the canvas has no size. */
  static of(canvas: HTMLCanvasElement, settings: GridSettings): GridPainter | null {
    const context = canvas.getContext("2d");
    const { width, height } = settings.camera;

    return context && width > 0 && height > 0 ? new GridPainter(canvas, context, settings) : null;
  }

  /** `now` in milliseconds; null draws everything lit and still. */
  paint(now: number | null, cells: Iterable<Cell>, edges: readonly Edge[], dots: readonly Dot[]): void {
    const { context: g, ratio, settings } = this;

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.drawImage(this.rest, 0, 0);
    g.scale(ratio, ratio);
    g.lineCap = "round";

    if (now !== null) {
      this.drawCells(now, cells);
    }

    g.shadowBlur = settings.blur * ratio;

    for (const edge of edges) {
      this.drawEdge(now, edge);
    }

    g.shadowBlur = 0;

    for (const dot of dots) {
      this.drawDot(now, dot);
    }
  }

  private drawRest(): void {
    const g = this.rest.getContext("2d");
    const { rows, line, lineAlpha } = this.settings;

    if (!g) {
      return;
    }

    g.scale(this.ratio, this.ratio);
    g.strokeStyle = line;
    g.lineWidth = 1;

    for (let r = rows[0]; r < rows[1]; r++) {
      const columns = this.perspective.columnsOf(r);

      g.beginPath();
      g.globalAlpha = lineAlpha(this.perspective.spot({ c: 0, r }).y);

      for (let c = -columns; c <= columns; c++) {
        if ((c + r) % 2 === 0) {
          this.traceEdges(g, c, r);
        }
      }

      g.stroke();
    }
  }

  private traceEdges(g: CanvasRenderingContext2D, c: number, r: number): void {
    const from = this.perspective.spot({ c, r });

    for (const [dc, dr] of GridPainter.OWN_EDGES) {
      const to = this.perspective.spot({ c: c + dc, r: r + dr });

      g.moveTo(from.x, from.y);
      g.lineTo(to.x, to.y);
    }
  }

  private drawCells(now: number, cells: Iterable<Cell>): void {
    const { context: g } = this;

    for (const { corners, hue, alpha, at } of cells) {
      const age = now - at;
      const [a, b, c] = corners.map((node) => this.perspective.spot(node));

      if (a && b && c) {
        g.globalAlpha = alpha * Math.min(1, age / 120 + 0.3) * Math.max(0, 1 - Math.max(0, age - 350) / 900);
        g.fillStyle = hue;
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        g.lineTo(c.x, c.y);
        g.fill();
      }
    }
  }

  private drawEdge(now: number | null, { from, to, hue, at, grow }: Edge): void {
    if (now !== null && now < at) {
      return;
    }

    const { context: g, settings } = this;
    const [a, b] = [this.perspective.spot(from), this.perspective.spot(to)];
    const part = now === null ? 1 : Math.min(1, (now - at) / grow);

    g.globalAlpha = GridPainter.life(now, at) * settings.depth(b.y);
    g.strokeStyle = hue;
    g.shadowColor = hue;
    g.lineWidth = settings.size(b.scale) * 0.46 + 0.6;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(a.x + (b.x - a.x) * part, a.y + (b.y - a.y) * part);
    g.stroke();
  }

  private drawDot(now: number | null, dot: Dot): void {
    if (now !== null && now < dot.at) {
      return;
    }

    const { context: g, settings } = this;
    const { x, y, scale } = this.perspective.spot(dot);
    const radius = settings.size(scale);
    const alpha = GridPainter.life(now, dot.at) * settings.depth(y);

    g.beginPath();
    g.arc(x, y, dot.isRing ? radius : radius * 0.68, 0, Math.PI * 2);
    g.globalAlpha = alpha;

    if (dot.isRing) {
      g.globalAlpha = Math.min(1, alpha * 3);
      g.fillStyle = settings.fill;
      g.fill();
      g.globalAlpha = alpha;
      g.lineWidth = 2;
      g.strokeStyle = dot.hue;
      g.stroke();
    } else {
      g.fillStyle = dot.hue;
      g.fill();
    }
  }

  /** How much is left of something lit at a moment, from 1 to 0. */
  private static life(now: number | null, at: number): number {
    return now === null ? 0.8 : Math.min(1, Math.max(0, 1 - (now - at - GridPainter.HOLD) / GridPainter.FADE));
  }
}
