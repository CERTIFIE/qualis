// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { BandLines } from "../components/hero/BandLines.tsx";
import { LitGrid } from "../components/hero/Lines/lib/lit-grid.ts";
import { StartLines } from "../components/hero/StartLines.tsx";
import { StillObserver } from "./kit/resize-observer.ts";

/** Gives the canvas its size as soon as it is observed, as a browser does. */
class SizeObserver extends StillObserver {
  private readonly notify: () => void;

  constructor(notify: () => void) {
    super();
    this.notify = notify;
  }

  override observe(): void {
    this.notify();
  }
}

let isStill: boolean;
let grid: Record<"start" | "stop" | "freeze" | "draw" | "lift", MockInstance>;

beforeEach(() => {
  isStill = false;
  const box = { left: 0, top: 0, right: 900, bottom: 700, width: 900, height: 700 } as DOMRect;
  const context = new Proxy({}, { get: () => () => {}, set: () => true }) as CanvasRenderingContext2D;

  vi.stubGlobal("ResizeObserver", SizeObserver);
  vi.stubGlobal("requestAnimationFrame", () => 1);

  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("motion") && isStill,
    addEventListener: vi.fn<() => void>(),
  }));

  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(900);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(700);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(box);
  Object.assign(PointerEvent.prototype, { getCoalescedEvents: () => [] });

  grid = {
    start: vi.spyOn(LitGrid.prototype, "start"),
    stop: vi.spyOn(LitGrid.prototype, "stop"),
    freeze: vi.spyOn(LitGrid.prototype, "freeze"),
    draw: vi.spyOn(LitGrid.prototype, "draw"),
    lift: vi.spyOn(LitGrid.prototype, "lift"),
  };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the lines behind a page", () => {
  it("follow the mouse over the band, and stop following it outside", () => {
    const { unmount } = render(<BandLines look="hero" mode="auto" moves />);

    expect(grid.start).toHaveBeenCalledOnce();

    fireEvent.pointerMove(window, { clientX: 300, clientY: 60 });
    expect(grid.draw).toHaveBeenCalledWith(300, 60);

    fireEvent.pointerMove(window, { clientX: 300, clientY: 720 });
    expect(grid.lift).toHaveBeenCalledOnce();

    unmount();
    expect(grid.stop).toHaveBeenCalledOnce();
  });

  it("stay still when the reader turned them off", () => {
    render(<StartLines look="hero" mode="dark" moves={false} />);
    fireEvent.pointerMove(window, { clientX: 300, clientY: 60 });

    expect(grid.freeze).toHaveBeenCalledOnce();
    expect(grid.draw).not.toHaveBeenCalled();
  });

  it("stay still when the system asks for less motion", () => {
    isStill = true;
    render(<StartLines look="hero" mode="light" moves />);
    fireEvent.pointerMove(window, { clientX: 300, clientY: 60 });

    expect(grid.start).not.toHaveBeenCalled();
    expect(grid.draw).not.toHaveBeenCalled();
  });
});
