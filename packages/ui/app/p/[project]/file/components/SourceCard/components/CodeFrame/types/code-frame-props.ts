import type { ReactNode } from "react";

/** Props of CodeFrame. */
export interface CodeFrameProps {
  /** How many marks of each kind the file has. */
  toolbar: { issues: number; duplications: number };
  legend: ReactNode;
  /** The source table. */
  children: ReactNode;
  notes?: ReactNode;
}
