import { PageWidth } from "@/components/shared/PageWidth";
import type { IssuesPageProps } from "@/types/issues-page-props";
import { ActiveFilters } from "./ActiveFilters";
import { DrawerToggle } from "./DrawerToggle";
import { IssueFacets } from "./IssueFacets";
import { IssueList } from "./IssueList";
import { IssuesBar } from "./IssuesBar";
import { MoreIssues } from "./MoreIssues";
import { TypeTiles } from "./TypeTiles";
import { useI18n } from "#i18n";

/** The issues of an analysis in one column, beside their filters. */
export function ReadIssues({ view }: IssuesPageProps) {
  const i18n = useI18n();
  const { t } = useI18n();

  return (
    <PageWidth>
      <div className="grid grid-cols-[264px_minmax(0,1fr)] items-start gap-8 tablet:grid-cols-1 tablet:gap-4">
        <aside
          className="sticky top-[76px] max-h-[calc(100vh-92px)] overflow-auto tablet:static tablet:hidden tablet:max-h-none tablet:rounded-card tablet:border tablet:border-line tablet:px-4 tablet:py-3.5 tablet:[&.open]:block"
          id="facets"
          aria-label={t("issues.filters")}
        >
          <IssueFacets view={view} />
        </aside>
        <div className="min-w-0">
          <TypeTiles view={view} />
          <IssuesBar view={view} toggle={<DrawerToggle count={view.active(i18n).length} />} />
          <ActiveFilters view={view} />
          <IssueList view={view} />
          <MoreIssues view={view} />
        </div>
      </div>
    </PageWidth>
  );
}
