import type { ReactNode } from "react";
import type { IssuesView } from "@/lib/issues-view";

/** Props of IssuesBar. */
export interface IssuesBarProps {
  view: IssuesView;
  /** The button of the filters, where they need one. */
  toggle?: ReactNode;
}
