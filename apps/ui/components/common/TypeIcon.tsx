import type { IssueType } from "@qualis/schema";
import { TYPE_ICON, cx } from "@/components/ui";

export function TypeIcon({ type, className }: { type: IssueType; className?: string }) {
  const Icon = TYPE_ICON[type];

  return <Icon className={cx(`ty-${type}`, className)} aria-hidden strokeWidth={1.75} />;
}
