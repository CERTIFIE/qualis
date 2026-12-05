import { useTranslations } from "next-intl";
import Link from "next/link";
import { fInt } from "@/lib/format";
import { type OverviewCardProps } from "./model";

/** Scope switch (new or overall code) and what new code means in this analysis. */
export function ScopeBar({ report, isNew, links }: OverviewCardProps) {
  const t = useTranslations("overview.scope");
  const o = report.measures.overall;
  const nc = report.measures.newCode;

  return (
    <div className="mb-[18px] flex flex-wrap items-center justify-between gap-3">
      <div className="seg" role="group" aria-label={t("label")}>
        <Link href={links.self({ scope: "new" })} aria-current={isNew ? "true" : undefined}>
          {t("new")}{nc && <span className="count">{fInt(nc.issues.total)}</span>}
        </Link>
        <Link href={links.self({ scope: "overall" })} aria-current={!isNew ? "true" : undefined}>
          {t("overall")}<span className="count">{fInt(o.issues.total)}</span>
        </Link>
      </div>
      <div className="text-[12.5px] text-faint">
        {report.analysis.newCode && nc ? (
          <>
            {t.rich("changed", {
              lines: fInt(nc.lines),
              reference: report.analysis.newCode.reference,
              base: report.analysis.newCode.baseRevision.slice(0, 7),
              code: (chunks) => <code className="mono">{chunks}</code>,
            })}
          </>
        ) : report.analysis.newCodeStatus ? (
          t("noNewCode", { message: report.analysis.newCodeStatus.message })
        ) : (
          t("noReference")
        )}
      </div>
    </div>
  );
}
