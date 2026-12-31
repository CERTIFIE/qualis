import type { ReactNode } from "react";
import type { FacetKey } from "@/types/issue-filters";
import type { IssuesView } from "@/lib/issues-view";

/** Props of FacetOption. */
export interface FacetOptionProps {
  view: IssuesView;
  facet: FacetKey;
  value: string;
  /** How many issues it would show. */
  count: number;
  /** The whole name, when the label is a part of it. */
  title?: string | undefined;
  children: ReactNode;
}
