import { IssueDetail } from "@/components/hero/IssueDetail";
import { Panes } from "@/components/hero/Panes";
import { Count } from "@/components/shared/Count";
import { Looks } from "@/components/shared/lib/looks";
import { PageWidth } from "@/components/shared/PageWidth";
import type { IssuesPageProps } from "@/types/issues-page-props";
import { ActiveFilters } from "./ActiveFilters";
import { IssueFacets } from "./IssueFacets";
import { IssueList } from "./IssueList";
import { IssuesBar } from "./IssuesBar";
import { MoreIssues } from "./MoreIssues";
import { useI18n } from "#i18n";

/** The issues of an analysis, with the one chosen beside the list: its lines and its rule. */
export function HeroIssues({ view, loaded }: IssuesPageProps) {
  const i18n = useI18n();
  const { selected } = view;
  const active = view.active(i18n);

  return (
    <PageWidth>
      <Panes detail={selected && <IssueDetail loaded={loaded} issue={selected} closeHref={view.closeLink()} />}>
        <div className={`${Looks.CARD} mb-3.5 px-4 pt-3.5`}>
          <IssuesBar view={view} />
          <details className="mb-3.5">
            <summary className={`${Looks.BUTTON} cursor-pointer`}>
              {i18n.t("issues.filters")}
              {active.length > 0 && <Count>{active.length}</Count>}
            </summary>
            <div className="mt-3.5 columns-2 gap-7 phone:columns-1 *:break-inside-avoid">
              <IssueFacets view={view} />
            </div>
          </details>
          <ActiveFilters view={view} />
        </div>
        <IssueList view={view} isBeside />
        <MoreIssues view={view} />
      </Panes>
    </PageWidth>
  );
}
