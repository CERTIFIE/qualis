import type { FunctionRef } from "@qualis/schema";

/** Props of HotspotRow. */
export interface HotspotRowProps {
  hotspot: FunctionRef;
  /** 1 for the first. */
  rank: number;
  /** How long its bar is, 0–100. */
  share: number;
  href: string;
}
