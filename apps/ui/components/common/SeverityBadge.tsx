import type { Severity } from "@qualis/schema";
import { SEVERITY_LABEL } from "@/lib/vocab";
import { SEVERITY_ICON } from "@/components/ui";

export function SeverityBadge({ severity }: { severity: Severity }) {
  const Icon = SEVERITY_ICON[severity];

  return (
    <span className={`sev sev-${severity}`}>
      <Icon aria-hidden strokeWidth={1.75} />
      {SEVERITY_LABEL[severity]}
    </span>
  );
}
