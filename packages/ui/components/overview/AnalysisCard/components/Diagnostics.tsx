import type { Diagnostic } from "@qualis/schema";
import { TriangleAlert } from "@/lib/icons";
import { Badge } from "@/components/shared/Badge";
import { useI18n } from "#i18n";

/** Messages shown at most. */
const LIMIT = 8;

/** The messages of the analysis, closed; the first ones, and how many more there are. */
export function Diagnostics({ diagnostics }: { diagnostics: Diagnostic[] }) {
  const { t } = useI18n();

  if (!diagnostics.length) {
    return <span className="text-faint">{t("analysis.noMessages")}</span>;
  }

  return (
    <details>
      <summary className="inline-flex cursor-pointer flex-wrap items-center gap-1.5">
        <Badge tone="warn">
          <TriangleAlert aria-hidden strokeWidth={1.75} />
          {t("count.messages", { count: diagnostics.length })}
        </Badge>
        <span className="text-xs text-faint">
          {t("analysis.from", { sources: [...new Set(diagnostics.map((d) => d.source))].join(", ") })}
        </span>
      </summary>
      <ul className="mt-2 list-disc pl-[18px] text-xs text-muted">
        {diagnostics.slice(0, LIMIT).map((d, i) => (
          <li key={`${i} ${d.message}`} className="mb-1">
            {d.message}
          </li>
        ))}
        {diagnostics.length > LIMIT && (
          <li className="text-faint">{t("analysis.moreMessages", { count: diagnostics.length - LIMIT })}</li>
        )}
      </ul>
    </details>
  );
}
