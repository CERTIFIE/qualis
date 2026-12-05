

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
  const o = report.measures.overall;
  const cov = scopeMeasures(report, isNew).coverage;
  const notInReports = report.files.filter((f) => f.coverage?.notInReports).length;

  return (
    <div className="card">
      <CardHeader
        title={isNew ? "Coverage on new code" : "Coverage"}
        docs={{ href: "/docs/coverage-and-tests#coverage", label: "How coverage is measured" }}
        subtitle={isNew ? "New lines the coverage reports know about" : report.coverageReports.length ? `${report.coverageReports.length} coverage report${report.coverageReports.length === 1 ? "" : "s"}` : "No coverage report"}
      />
      <div className="card-bd">
        {cov && cov.coverage !== null ? (
          <>
            <div className="health-cov flex items-center gap-6">
              <Ring pct={cov.coverage} center={<><b>{cov.coverage.toFixed(1)}%</b><small>combined</small></>} label={`Coverage ${cov.coverage}%`} />
              <div className="grid w-full min-w-0 flex-1 gap-3.5">
                <CoverageBar label="Line coverage" pct={cov.lineCoverage} detail={`${fInt(cov.coveredLines)} of ${fInt(cov.linesToCover)} lines · ${fInt(cov.uncoveredLines)} uncovered`} />
                <CoverageBar label="Branch coverage" pct={cov.branchCoverage} detail={cov.conditionsToCover ? `${fInt(cov.coveredConditions)} of ${fInt(cov.conditionsToCover)} conditions` : "no branch data"} />
              </div>
            </div>
            {!isNew && notInReports > 0 && (
              <div className="mt-4">
                <Note warn icon={TriangleAlert}>
                  <b>{notInReports} files</b> are not in any coverage report and count as not covered (<code>coverage.missingFiles</code>).
                </Note>
              </div>
            )}
          </>
        ) : (
          <Empty icon={Target} title={isNew && o.coverage ? "No coverage on new code" : missingTitle("coverage", report.analysis.missingData?.coverage)}>
            {isNew && o.coverage ? (
              "The coverage reports name none of the new lines."
            ) : (
              <MissingDataHint data={report.analysis.missingData?.coverage}>
                Add <code>coverage.reports</code> (LCOV, Cobertura, OpenCover, JaCoCo, Clover or Go) or <code>--coverage</code> to the analysis.
              </MissingDataHint>
            )}
          </Empty>
        )}
      </div>
    </div>
  );
}
