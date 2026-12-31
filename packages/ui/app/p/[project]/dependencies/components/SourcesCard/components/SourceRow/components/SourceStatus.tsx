import type { DependencySourceStatus } from "@qualis/schema";
import { CircleCheck, CircleMinus, CircleX, TriangleAlert } from "@/lib/icons";
import { Badge } from "@/components/shared/Badge";
import { useI18n } from "#i18n";

/** Whether a source of advisories answered, and for how many packages. */
export function SourceStatus({ source }: { source: DependencySourceStatus }) {
  const { t } = useI18n();
  const { id, status, checked, total, message } = source;
  const isNvd = id === "nvd";

  switch (status) {
    case "disabled":
      return (
        <Badge tone="faint" title={message}>
          <CircleMinus aria-hidden strokeWidth={1.75} /> {t("dependencies.off")}
        </Badge>
      );
    case "ok":
      return (
        <Badge tone="ok" title={message}>
          <CircleCheck aria-hidden strokeWidth={1.75} />{" "}
          {t(isNvd ? "dependencies.confirmed" : "dependencies.checked", { count: checked })}
        </Badge>
      );
    case "failed":
      return (
        <Badge tone="fail" title={message}>
          <CircleX aria-hidden strokeWidth={1.75} />
          {t("dependencies.unreachable")}
        </Badge>
      );
    default:
      return (
        <Badge tone="warn" title={message}>
          <TriangleAlert aria-hidden strokeWidth={1.75} />
          {t(isNvd ? "dependencies.confirmedOf" : "dependencies.checkedOf", { checked, total })}
        </Badge>
      );
  }
}
