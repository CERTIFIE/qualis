import type { DependencySourceStatus } from "@qualis/schema";
import { useTranslations } from "next-intl";
import { CircleCheck, CircleMinus, CircleX, TriangleAlert } from "@/components/icons";
import { Badge } from "@/components/common/Badge";
import { fInt } from "@/lib/format";

/** What an advisory source answered: disabled, every package checked, part of them, or not reachable. */
export function SourceBadge({ source: s }: { source: DependencySourceStatus }) {
  const t = useTranslations("dependencies.source");
  const what = s.id === "nvd" ? "cves" : "packages";

  if (s.status === "disabled") {
    return (
      <Badge className="b-nd" title={s.message}>
        <CircleMinus aria-hidden strokeWidth={1.75} /> {t("disabled")}
      </Badge>
    );
  }

  if (s.status === "ok") {
    return (
      <Badge className="b-ok" title={s.message}>
        <CircleCheck aria-hidden strokeWidth={1.75} /> {t(`${what}All`, { checked: fInt(s.checked) })}
      </Badge>
    );
  }

  return (
    <Badge className={s.status === "failed" ? "b-fail" : "b-warn"} title={s.message}>
      {s.status === "failed" ? <CircleX aria-hidden strokeWidth={1.75} /> : <TriangleAlert aria-hidden strokeWidth={1.75} />}
      {s.status === "failed" ? t("unreachable") : t(`${what}Part`, { checked: fInt(s.checked), total: fInt(s.total) })}
    </Badge>
  );
}
