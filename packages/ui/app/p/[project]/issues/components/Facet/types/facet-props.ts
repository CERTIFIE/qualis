import type { ReactNode } from "react";
import type { FacetKey } from "@/types/issue-filters";
import type { IssuesView } from "@/lib/issues-view";

/** Props of Facet. */
export interface FacetProps {
  view: IssuesView;
  facet: FacetKey;
  title: string;
  children: ReactNode;
}
