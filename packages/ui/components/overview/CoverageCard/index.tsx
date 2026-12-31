import { Card } from "@/components/shared/Card";
import { CardBody } from "@/components/shared/CardBody";
import { TriangleAlert } from "@/lib/icons";
import { CardHeader } from "@/components/shared/CardHeader";
import { Note } from "@/components/shared/Note";
import type { OverviewView } from "@/lib/overview-view";
import { CoverageFigures } from "./components/CoverageFigures";
import { NoCoverage } from "./components/NoCoverage";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";
import type { I18n } from "@/lib/i18n/i18n";

function subtitleOf({ isNew, report }: OverviewView, { t }: I18n): string {
  if (isNew) {
    return t("coverage.newLines");
  }

  return report.coverageReports.length
    ? t("count.coverageReports", { count: report.coverageReports.length })
    : t("coverage.noReport");
}

export function CoverageCard({ view }: { view: OverviewView }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { coverage } = view.measures;
  const unreported = view.isNew ? 0 : view.report.files.filter((f) => f.coverage?.notInReports).length;

  return (
    <Card>
      <CardHeader
        title={view.isNew ? t("coverage.onNew") : t("term.coverage")}
        docs={{ href: "/docs/coverage-and-tests#coverage", label: t("help.coverage") }}
        subtitle={subtitleOf(view, i18n)}
      />
      <CardBody>
        {coverage?.coverage == null ? <NoCoverage view={view} /> : <CoverageFigures measures={coverage} />}
        {coverage?.coverage != null && unreported > 0 && (
          <div className="mt-4">
            <Note warn icon={TriangleAlert}>
              <Rich message="coverage.unreported" params={{ count: unreported }} />
            </Note>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
