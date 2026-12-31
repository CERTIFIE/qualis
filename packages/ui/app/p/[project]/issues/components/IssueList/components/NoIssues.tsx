import Link from "next/link";
import { Card } from "@/components/shared/Card";
import { Looks } from "@/components/shared/lib/looks";
import { Search } from "@/lib/icons";
import { Empty } from "@/components/shared/Empty";
import type { IssuesView } from "@/lib/issues-view";
import { useI18n } from "#i18n";

/** Why the list is empty: the filters, or an analysis without issues. */
export function NoIssues({ view }: { view: IssuesView }) {
  const { t } = useI18n();

  if (!view.report.issues.length) {
    return (
      <Card>
        <Empty icon={Search} title={t("issues.none")}>
          {t("issues.noneFound")}
        </Empty>
      </Card>
    );
  }

  return (
    <Card>
      <Empty icon={Search} title={t("issues.noMatch")}>
        {t("issues.noMatchHint")}
      </Empty>
      <div className="pb-5 text-center">
        <Link className={Looks.BUTTON} href={view.unfilteredLink({ keepSort: false })}>
          {t("issues.clearAllFilters")}
        </Link>
      </div>
    </Card>
  );
}
