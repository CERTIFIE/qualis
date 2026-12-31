import Link from "next/link";
import { GateStatus } from "./lib/gate-status";
import { HeaderField } from "./HeaderField";
import { useI18n } from "#i18n";

/** The quality gate of an analysis in the header; null when there is no analysis. */
export function GatePill({ status, href }: { status: "passed" | "failed" | null; href?: string }) {
  const { t } = useI18n();
  const { className, icon: Icon } = GateStatus.PILL[status ?? "none"];
  const body = (
    <>
      <Icon aria-hidden strokeWidth={1.75} />
      {status ? t(`status.${status}`) : t("term.noAnalysis")}
    </>
  );

  return (
    <HeaderField label={t("term.qualityGate")}>
      {href ? (
        <Link href={href} className={className}>
          {body}
        </Link>
      ) : (
        <span className={className}>{body}</span>
      )}
    </HeaderField>
  );
}
