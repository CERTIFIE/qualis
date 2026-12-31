import type { ReactNode } from "react";

/** Props of Shell: its parts, drawn on the server. */
export interface ShellProps {
  bar: ReactNode;
  settings: ReactNode;
  rail: ReactNode;
  band: ReactNode;
  children: ReactNode;
}
