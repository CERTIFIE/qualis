import type { IssueType, Severity } from "@qualis/schema";
import type { ReactNode } from "react";

/** Props of IssueItem. */
export interface IssueItemProps {
  type: IssueType;
  /** What the icon stands for, as a tooltip. */
  typeTitle?: string;
  message: string;
  href: string;
  /** False when the page of the link is the same one, which keeps its place. */
  scroll?: boolean;
  severity: Severity;
  /** Its details are beside the list. */
  isSelected?: boolean;
  /** The facts under the message. */
  children: ReactNode;
}
