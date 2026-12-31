import { CircleCheck, CircleMinus, CircleX } from "@/lib/icons";
import { Badge } from "@/components/shared/Badge";
import type { GateSummary } from "@/types/gate-summary";
import { useI18n } from "#i18n";

/** How many projects of a solution fail their quality gate. */
export function GateSummaryBadge({ gate }: { gate: GateSummary }) {
  const { t } = useI18n();

  switch (gate.status) {
    case "none":
      return (
        <Badge tone="faint">
          <CircleMinus aria-hidden />
          {t("term.noAnalysis")}
        </Badge>
      );
    case "failed":
      return (
        <Badge tone="fail">
          <CircleX aria-hidden />
          {t("solution.failing", { failed: gate.failed.length, total: gate.analysed })}
        </Badge>
      );
    default:
      return (
        <Badge tone="ok">
          <CircleCheck aria-hidden />
          {gate.analysed === 1 ? t("status.passed") : t("solution.allPassed", { count: gate.analysed })}
        </Badge>
      );
  }
}
