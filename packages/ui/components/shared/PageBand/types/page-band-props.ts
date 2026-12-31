import type { ReactNode } from "react";

/** Props of PageBand. */
export interface PageBandProps {
  children: ReactNode;
  /** The tabs on its bottom edge. */
  tabs?: ReactNode;
}
