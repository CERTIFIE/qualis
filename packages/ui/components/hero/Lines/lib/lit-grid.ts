import type { Cell } from "../types/cell";
import type { Dot } from "../types/dot";
import type { Edge } from "../types/edge";
import type { GridNode } from "../types/grid-node";
import type { GridSettings } from "../../types/grid-settings";
import type { Walk } from "../types/walk";
import type { Wander } from "../../types/wander";
import { GridPainter } from "./grid-painter";

/**
 * The lines on the grid. The mouse draws its own path: each node it passes joins the last one, and the cells around it
 * glow. Where the settings let them wander, short paths light up by themselves too. All of it fades.
 */
export class LitGrid {
  private static readonly DIRECTIONS = {
    up: [0, -2],
    right: [1, -1],
    left: [-1, -1],
    out: [1, 1],
    back: [-1, 1],
  } as const;
  /** Milliseconds for each edge of a path that lights up by itself. */
  private static readonly STEP = 150;
  private readonly painter: GridPainter;
  private readonly settings: GridSettings;
  private edges: Edge[] = [];
  private dots: Dot[] = [];
  private readonly cells = new Map<string, Cell>();
  private walks: Walk[] = [];
  private pen: (GridNode & { hue: number; at: number }) | null = null;
  private frame = 0;
  private nextWalk = 0;

  constructor(painter: GridPainter, settings: GridSettings) {
    this.painter = painter;
    this.settings = settings;
  }

  start(): void {
    this.wake();
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** Two whole paths and nothing that moves. */
  freeze(): void {
    const { wander } = this.settings;

    if (wander) {
      this.begin(wander, 0);
      this.begin(wander, 0);

      for (const walk of this.walks) {
        while (this.step(wander, walk)) {
          // One edge at a time, to the end.
        }
      }
    }

    this.painter.paint(null, [], this.edges, this.dots);
  }

  /** The mouse is here, in pixels of the canvas: its path goes on along the grid, a colour for each edge. */
  draw(x: number, y: number): void {
    const now = performance.now();
    const to = this.painter.perspective.nodeAt(x, y);

    if (!this.pen || now - this.pen.at > GridPainter.HOLD + GridPainter.FADE) {
      this.pen = { ...to, hue: this.pen ? this.pen.hue + 1 : 0, at: now };
      this.dots.push({ ...to, hue: this.hue(this.pen.hue), isRing: false, at: now });
    } else if (to.c === this.pen.c && to.r === this.pen.r) {
      return;
    } else {
      this.extend(this.pen, to, now);
    }

    this.glow(to, now);
    this.wake();
  }

  /** The mouse left: its next path starts elsewhere. */
  lift(): void {
    this.pen = null;
  }

  /** Draws where the pointer passed over the canvas, whose place in the window is the box, and lifts the pen outside. */
  follow(event: PointerEvent, { left, top, right, bottom }: DOMRect): void {
    for (const { clientX: x, clientY: y } of [...event.getCoalescedEvents(), event]) {
      if (x >= left && x < right && y >= top && y < bottom) {
        this.draw(x - left, y - top);
      } else {
        this.lift();
      }
    }
  }

  private extend(pen: GridNode & { hue: number; at: number }, to: GridNode, now: number): void {
    for (let n = 0; n < 40 && (pen.c !== to.c || pen.r !== to.r); n++) {
      const from = { c: pen.c, r: pen.r };
      const [dc, dr] = LitGrid.towards(to.c - pen.c, to.r - pen.r, n % 2 === 1);
      const at = now + n * 22;

      pen.c += dc;
      pen.r += dr;
      this.edges.push({ from, to: { c: pen.c, r: pen.r }, hue: this.hue(pen.hue), at, grow: 90 });
      pen.hue++;
      this.dots.push({ c: pen.c, r: pen.r, hue: this.hue(pen.hue), isRing: true, at: at + 60 });
    }

    pen.at = now;
  }

  /** The edge that goes nearer to a node `columns` and `rows` away. */
  private static towards(columns: number, rows: number, isOdd: boolean): readonly [number, number] {
    const isVertical = columns === 0 || (isOdd && Math.abs(rows) > Math.abs(columns));

    return isVertical ? [0, Math.sign(rows) * 2] : [Math.sign(columns), Math.sign(rows) || (isOdd ? 1 : -1)];
  }

  private glow({ c, r }: GridNode, now: number): void {
    for (let dc = -2; dc <= 2; dc++) {
      for (let dr = -4; dr <= 3; dr++) {
        if ((dc + dr) % 2 === 0) {
          this.glowCell({ c, r }, dc, dr, -1, now);
          this.glowCell({ c, r }, dc, dr, 1, now);
        }
      }
    }
  }

  private glowCell({ c, r }: GridNode, dc: number, dr: number, side: -1 | 1, now: number): void {
    const far = Math.hypot(dc + side / 3, (dr + 1) * 0.577);

    if (far >= 2) {
      return;
    }

    const [column, row] = [c + dc, r + dr];

    this.cells.set(`${column} ${row} ${side}`, {
      corners: [
        { c: column, r: row },
        { c: column, r: row + 2 },
        { c: column + side, r: row + 1 },
      ],
      hue: this.hue(column * 7 + row * 13 + side * 5),
      alpha: (far < 1.1 ? 0.14 : 0.075) * this.settings.glow,
      at: now,
    });
  }

  private hue(n: number): string {
    return this.settings.hues.at(n % this.settings.hues.length) ?? this.settings.line;
  }

  /** Runs while something is lit, or may light up by itself. */
  private wake(): void {
    if (!this.frame) {
      this.frame = requestAnimationFrame((now) => this.tick(now));
    }
  }

  private tick(now: number): void {
    const { wander } = this.settings;
    const old = now - GridPainter.HOLD - GridPainter.FADE;

    if (wander) {
      this.wanderOn(wander, now);
    }

    this.edges = this.edges.filter((edge) => edge.at > old);
    this.dots = this.dots.filter((dot) => dot.at > old);

    for (const [key, cell] of this.cells) {
      if (now - cell.at > GridPainter.GLOW) {
        this.cells.delete(key);
      }
    }

    this.painter.paint(now, this.cells.values(), this.edges, this.dots);
    this.frame = 0;

    if (wander || this.edges.length > 0 || this.dots.length > 0 || this.cells.size > 0) {
      this.wake();
    }
  }

  private wanderOn(wander: Wander, now: number): void {
    if (now > this.nextWalk) {
      this.begin(wander, now);

      this.nextWalk = now + wander.every * (0.65 + Math.random() * 0.8);
    }

    this.walks = this.walks.filter((walk) => {
      // The page was hidden: it goes on from here, without catching up.
      if (now - walk.at > 500) {
        walk.at = now;
      }

      while (now >= walk.at) {
        if (!this.step(wander, walk)) {
          return false;
        }
      }

      return true;
    });
  }

  private begin(wander: Wander, now: number): void {
    for (let n = 0; n < 30; n++) {
      const { x, y } = wander.seed();
      const node = this.painter.perspective.nodeAt(x, y);

      if (this.isFree(wander, node)) {
        const hue = Math.floor(Math.random() * this.settings.hues.length);

        this.walks.push({
          ...node,
          hue,
          run: Math.floor(Math.random() * wander.runs),
          left: 8 + Math.floor(Math.random() * 8),
          at: now,
        });

        this.dots.push({ ...node, hue: this.hue(hue), isRing: false, at: now });

        return;
      }
    }
  }

  /** Lights the next edge of a path; false when it ends. */
  private step(wander: Wander, walk: Walk): boolean {
    const { up, right, left, out, back } = LitGrid.DIRECTIONS;
    const turns = Math.random() < 0.5 ? [right, left, out, back] : [left, right, back, out];
    const next = (walk.run > 0 ? [up, right, left] : turns)
      .map(([dc, dr]) => ({ c: walk.c + dc, r: walk.r + dr }))
      .find((node) => this.isFree(wander, node));

    if (!next) {
      return false;
    }

    this.edges.push({
      from: { c: walk.c, r: walk.r },
      to: next,
      hue: this.hue(walk.hue),
      at: walk.at,
      grow: LitGrid.STEP,
    });

    Object.assign(walk, next);

    const isTurn = walk.run <= 0;

    if (isTurn) {
      walk.hue++;
      walk.run = Math.floor(Math.random() ** 1.6 * wander.runs);
    } else {
      walk.run--;
    }

    this.dots.push({ ...next, hue: this.hue(walk.hue), isRing: isTurn, at: walk.at + LitGrid.STEP * 0.8 });

    walk.at += LitGrid.STEP;
    walk.left--;

    return walk.left > 0;
  }

  private isFree(wander: Wander, node: GridNode): boolean {
    return wander.isFree(this.painter.perspective.spot(node), node.r);
  }
}
