"use client";

import { useRef } from "react";
import { useLitGrid } from "./lib/use-lit-grid";
import type { LinesProps } from "./types/lines-props";

/** The grid in perspective with its coloured lines. It is decoration: nothing is said by it alone. */
export function Lines({ className, ...drawing }: LinesProps) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useLitGrid(canvas, drawing);

  return <canvas ref={canvas} className={className} aria-hidden />;
}
