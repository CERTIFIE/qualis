import type { ReactNode } from "react";

/** Props of Ring. */
export interface RingProps {
  pct: number | null;
  /** Width and height, in pixels. */
  size?: number;
  stroke?: number;
  color?: string;
  center: ReactNode;
  /** What the ring says, for screen readers. */
  label: string;
  small?: boolean;
}
