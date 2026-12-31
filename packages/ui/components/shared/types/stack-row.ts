import type { ReactNode } from "react";

/** A part of a stacked bar. */
export interface StackRow {
  key: string;
  label: ReactNode;
  /** The label as plain text. */
  text: string;
  value: number;
  /** The background class of its colour. */
  color: string;
}
