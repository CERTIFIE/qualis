import { Target } from "@/lib/icons";
import { Empty } from "@/components/shared/Empty";
import { MissingDataTitle } from "@/components/overview/lib/missing-data-title";
import type { OverviewView } from "@/lib/overview-view";
import { MissingDataHint } from "../../MissingDataHint";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

/** Why there is no coverage to show in the scope. */
export function NoCoverage({ view }: { view: OverviewView }) {
  const { t } = useI18n();
  const missing = view.report.analysis.missingData?.coverage;

  if (view.isNew && view.overall.coverage) {
    return (
      <Empty icon={Target} title={t("coverage.noneOnNew")}>
        {t("coverage.noneOnNewHint")}
      </Empty>
    );
  }

  return (
    <Empty icon={Target} title={t(MissingDataTitle.of("coverage", missing))}>
      <MissingDataHint data={missing}>
        <Rich message="coverage.addReports" />
      </MissingDataHint>
    </Empty>
  );
}
