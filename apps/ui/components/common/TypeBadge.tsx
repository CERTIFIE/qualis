import type { IssueType } from "@qualis/schema";
import { TYPE_LABEL } from "@/lib/vocab";

export function TypeBadge({ type }: { type: IssueType }) {
  return <span className={`tb tb-${type}`}>{TYPE_LABEL[type].badge}</span>;
}
