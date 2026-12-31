import type { ReactNode } from "react";

/** A project of the table, drawn on the server, with what the filters ask of it. */
export interface TableRow {
  key: string;
  /** The solution it is in, that can be a favorite as a whole. */
  solution: string | null;
  isFailing: boolean;
  row: ReactNode;
}
