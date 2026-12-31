import type { Report } from "@qualis/schema";
import Link from "next/link";
import { Count } from "@/components/shared/Count";
import { Segmented } from "@/components/shared/Segmented";
import { Looks } from "@/components/shared/lib/looks";
import type { OverviewView } from "@/lib/overview-view";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";
import type { I18n } from "@/lib/i18n/i18n";

/** What the new code is compared with, or why there is none. */
function referenceOf({ analysis: { newCode, newCodeStatus }, measures }: Report, { t }: I18n) {
  if (newCode && measures.newCode) {
    return (
      <Rich
        message="overview.changedSince"
        params={{
          count: measures.newCode.lines,
          reference: newCode.reference,
          revision: newCode.baseRevision.slice(0, 7),
        }}
      />
    );
  }

  return newCodeStatus ? t("overview.noNewCodeBecause", { reason: newCodeStatus.message }) : t("overview.noReference");
}

/** The choice between the new code and all of it. */
export function ScopeBar({ view }: { view: OverviewView }) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const { newCode, overall } = view.report.measures;

  return (
    <div className="mb-[18px] flex flex-wrap items-center justify-between gap-3">
      <Segmented label={t("overview.scope")}>
        <Link
          className={Looks.SEGMENT}
          href={view.self({ scope: "new" })}
          aria-current={view.isNew ? "true" : undefined}
        >
          {t("term.newCode")}
          {newCode && <Count>{format.integer(newCode.issues.total)}</Count>}
        </Link>
        <Link
          className={Looks.SEGMENT}
          href={view.self({ scope: "overall" })}
          aria-current={view.isNew ? undefined : "true"}
        >
          {t("term.overallCode")}
          <Count>{format.integer(overall.issues.total)}</Count>
        </Link>
      </Segmented>
      <div className="text-[12.5px] text-faint">{referenceOf(view.report, i18n)}</div>
    </div>
  );
}
