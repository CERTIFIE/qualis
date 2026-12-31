import type { IssueType } from "@qualis/schema";
import { IssueColors } from "./lib/issue-colors";
import { IssueIcons } from "./lib/issue-icons";

export function TypeIcon({ type }: { type: IssueType }) {
  const Icon = IssueIcons.TYPE[type];

  return <Icon className={IssueColors.TYPE[type]} aria-hidden strokeWidth={1.75} />;
}
