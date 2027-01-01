import Link from "next/link";
import { PageBand } from "@/components/shared/PageBand";
import { PageTitle } from "@/components/shared/PageTitle";
import { Trail } from "@/components/shared/Trail";
import { FavButton } from "@/components/favorites/FavButton";
import { ChevronRight, CircleX } from "@/lib/icons";
import { GateStatus } from "@/components/shared/lib/gate-status";
import { HeaderField } from "@/components/shared/HeaderField";
import type { GateSummary } from "@/types/gate-summary";
import type { SolutionHeaderProps } from "./types/solution-header-props";
import { SolutionChips } from "./components/SolutionChips";
import { SolutionTabs } from "./components/SolutionTabs";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";
import type { I18n } from "@/lib/i18n/i18n";

/** How many gates fail, in words. */
function gateText({ status, failed, analysed }: GateSummary, { t }: I18n): string {
  switch (status) {
    case "none":
      return t("term.noAnalysis");
    case "failed":
      return t("solution.failing", { failed: failed.length, total: analysed });
    default:
      return t("solution.allPassed", { count: analysed });
  }
}

/** The top of the page of a solution: its name, its facts and the gates of its projects. */
export function SolutionHeader({ solution, metrics, active = "overview" }: SolutionHeaderProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const { gate } = metrics;
  const { className, icon: Icon } = GateStatus.PILL[gate.status];

  return (
    <PageBand tabs={solution.evidence > 0 && <SolutionTabs solution={solution} active={active} />}>
      <Trail>
        <Link href="/projects">{t("page.projects")}</Link>
        <ChevronRight aria-hidden className="size-3" />
        <span className="normal-case tracking-normal text-fg">{solution.name}</span>
      </Trail>
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0">
          <PageTitle>
            {solution.name}
            <FavButton kind="solutions" id={solution.id} name={solution.name} inline />
          </PageTitle>
          <SolutionChips folder={solution.folder} metrics={metrics} />
        </div>
        <div className="flex flex-wrap items-end gap-2.5">
          <HeaderField label={t("solution.gates")}>
            <span className={className}>
              <Icon aria-hidden strokeWidth={1.75} />
              {gateText(gate, i18n)}
            </span>
          </HeaderField>
        </div>
      </div>
      {gate.failed.length > 0 && (
        <div className="mt-1.5 max-w-[680px] text-[13px] flex flex-wrap items-center gap-1.5 text-danger">
          <CircleX aria-hidden className="size-3.5" />
          <span>
            <Rich
              message="solution.failingNames"
              tags={{
                names: () =>
                  gate.failed.map(({ key, name }, i) => (
                    <span key={key}>
                      {i > 0 && ", "}
                      <b className="font-medium">{name}</b>
                    </span>
                  )),
              }}
            />
          </span>
        </div>
      )}
    </PageBand>
  );
}
