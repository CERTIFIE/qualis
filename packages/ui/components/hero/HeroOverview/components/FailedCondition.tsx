import type { QualityGateConditionResult } from "@qualis/schema";
import Link from "next/link";
import { GateCondition } from "@/components/overview/GateCondition";
import { Looks } from "@/components/shared/lib/looks";
import { GateCauses } from "@/components/hero/HeroOverview/lib/gate-causes";
import { Code } from "@/lib/icons";
import type { OverviewView } from "@/lib/overview-view";
import { CauseRows } from "./CauseRows";
import { useI18n } from "#i18n";

/** The causes shown for a condition; the rest are a link away. */
const SHOWN = 5;

/** A condition that fails, and what to fix for it to pass. */
export function FailedCondition({ view, condition }: { view: OverviewView; condition: QualityGateConditionResult }) {
  const { t } = useI18n();
  const { issues, files } = GateCauses.of(view.report, condition);
  const more = issues.length - SHOWN;

  return (
    <div className="border-b border-line">
      <div className="bg-soft">
        <GateCondition condition={condition} />
      </div>
      <CauseRows view={view} issues={issues.slice(0, SHOWN)} />
      {files.slice(0, SHOWN).map(({ path, lines }) => (
        <Link
          key={path}
          href={view.fileLink(path, lines[0] ?? 1)}
          className="flex items-center gap-3 border-b border-line px-4 py-2.5 text-[13px] last:border-b-0 hover:bg-soft"
        >
          <Code aria-hidden className="size-4 flex-none text-danger" strokeWidth={1.75} />
          <span className="min-w-0 flex-1 truncate font-mono text-[12.5px]" title={path}>
            {path}
          </span>
          <span className="flex-none text-[12px] text-danger">
            {t("overview.linesNotCovered", { count: lines.length })}
          </span>
        </Link>
      ))}
      {more > 0 && (
        <div className="px-4 py-2.5 text-[12.5px]">
          <Link className={Looks.LINK} href={view.issuesLink()}>
            {t("overview.moreIssues", { count: more })}
          </Link>
        </div>
      )}
    </div>
  );
}
