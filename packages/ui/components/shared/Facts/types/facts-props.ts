import type { ReactNode } from "react";

/** Props of Facts. */
export interface FactsProps {
  /** A `div` with its `dt` and its `dd` for each. */
  children: ReactNode;
  /** Less room for the names, in a narrow card. */
  isNarrow?: boolean;
  className?: string;
}
