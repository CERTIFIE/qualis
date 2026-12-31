import type { ReactNode } from "react";
import type { Icon } from "@/lib/icons";

/** A place the rail leads to. */
export interface RailItem {
  icon: Icon;
  label: ReactNode;
  href: string;
  count?: number | null;
  isCurrent: boolean;
}
