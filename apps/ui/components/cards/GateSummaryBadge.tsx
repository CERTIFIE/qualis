import { useTranslations } from "next-intl";
import { CircleCheck, CircleMinus, CircleX } from "@/components/icons";
import { Badge } from "@/components/common/Badge";
import { type GateSummary } from "@/lib/solutions";

export function GateSummaryBadge({ gate }: { gate: GateSummary }) {
  const t = useTranslations("cards.gate");

  if (gate.status === "none") {
    return (
      <Badge className="b-nd">
        <CircleMinus aria-hidden />
        {t("none")}
      </Badge>
    );
  }

  if (gate.status === "failed") {
    return (
      <Badge className="b-fail">
        <CircleX aria-hidden />
        {t("failing", { failed: gate.failed.length, total: gate.analysed })}
      </Badge>
    );
  }

  return (
    <Badge className="b-ok">
      <CircleCheck aria-hidden />
      {gate.analysed === 1 ? t("passed") : t("allPassed", { count: gate.analysed })}
    </Badge>
  );
}
