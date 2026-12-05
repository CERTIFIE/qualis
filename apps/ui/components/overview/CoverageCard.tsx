import { useTranslations } from "next-intl";
import { Target, TriangleAlert } from "@/components/icons";
import { CardHeader } from "@/components/common/CardHeader";
import { Empty } from "@/components/common/Empty";
import { Note } from "@/components/common/Note";
import { Ring } from "@/components/common/Ring";
import { fInt } from "@/lib/format";
import { CoverageBar } from "./CoverageBar";
import { MissingDataHint } from "./MissingDataHint";
import { missingTitle, scopeMeasures, type OverviewCardProps } from "./model";

/** Coverage card: combined, line and branch coverage, or why there is none. */
export function CoverageCard({ report, isNew }: Omit<OverviewCardProps, "links">) {
  const t = useTranslations("overview");
  const o = report.measures.overall;
  const cov = scopeMeasures(report, isNew).coverage;
  const notInReports = report.files.filter((f) => f.coverage?.notInReports).length;

  return (
    <div className="card">
      <CardHeader
        title={isNew ? t("tiles.newCoverage") : t("tiles.coverage")}
        docs={{ href: "/docs/coverage-and-tests#coverage", label: t("coverage.docs") }}
        subtitle={isNew ? t("coverage.newSubtitle") : report.coverageReports.length ? t("coverage.reports", { count: report.coverageReports.length }) : t("missing.noCoverageReport")}
      />
      <div className="card-bd">
        {cov && cov.coverage !== null ? (
          <>
            <div className="health-cov flex items-center gap-6">
              <Ring pct={cov.coverage} center={<><b>{cov.coverage.toFixed(1)}%</b><small>{t("coverage.combined")}</small></>} label={t("coverage.ring", { value: cov.coverage })} />
              <div className="grid w-full min-w-0 flex-1 gap-3.5">
                <CoverageBar label={t("coverage.line")} pct={cov.lineCoverage} detail={t("coverage.lineDetail", { covered: fInt(cov.coveredLines), total: fInt(cov.linesToCover), uncovered: fInt(cov.uncoveredLines) })} />
                <CoverageBar label={t("coverage.branch")} pct={cov.branchCoverage} detail={cov.conditionsToCover ? t("coverage.branchDetail", { covered: fInt(cov.coveredConditions), total: fInt(cov.conditionsToCover) }) : t("coverage.noBranchData")} />
              </div>
            </div>
            {!isNew && notInReports > 0 && (
              <div className="mt-4">
                <Note warn icon={TriangleAlert}>
                  {t.rich("coverage.notInReports", { count: notInReports, b: (chunks) => <b>{chunks}</b>, code: (chunks) => <code>{chunks}</code> })}
                </Note>
              </div>
            )}
          </>
        ) : (
          <Empty icon={Target} title={isNew && o.coverage ? t("coverage.noNewCoverage") : missingTitle("coverage", report.analysis.missingData?.coverage, t)}>
            {isNew && o.coverage ? (
              t("coverage.noNewLines")
            ) : (
              <MissingDataHint data={report.analysis.missingData?.coverage}>
                {t.rich("coverage.howTo", { code: (chunks) => <code>{chunks}</code> })}
              </MissingDataHint>
            )}
          </Empty>
        )}
      </div>
    </div>
  );
}
