import type { Severity } from "@qualis/schema";
import { useTranslations } from "next-intl";
import { SEVERITY_ICON } from "@/components/ui";

export function SeverityBadge({ severity }: { severity: Severity }) {
  const t = useTranslations("vocab.severity");
  const Icon = SEVERITY_ICON[severity];

  return (
    <span className={`sev sev-${severity}`}>
      <Icon aria-hidden strokeWidth={1.75} />
      {t(severity)}
    </span>
  );
}
