import { Card } from "@/components/shared/Card";
import { CardBody } from "@/components/shared/CardBody";
import { CardLooks } from "@/components/shared/lib/card-looks";
import { CircleCheck, EyeOff } from "@/lib/icons";
import { Empty } from "@/components/shared/Empty";
import type { FileView } from "@/lib/file-view";
import type { SourceResult } from "@/lib/projects/source-reader";
import { ReportFacts } from "@/lib/report-facts";
import { IssueLine } from "./components/IssueLine";
import { WhyNoSource } from "./components/WhyNoSource";
import { useI18n } from "#i18n";

/** What the report knows of a file whose source cannot be shown. */
export function SourceUnavailable({ view, source }: { view: FileView; source: SourceResult }) {
  const { t, format } = useI18n();
  const { file, issues } = view;
  const { coverage } = file;

  return (
    <Card>
      <Empty icon={EyeOff} title={t("source.unavailable")}>
        <WhyNoSource source={source} path={"path" in source ? source.path : file.path} />
      </Empty>
      <div className={`${CardLooks.HEADER} border-t`}>
        <h2 className={CardLooks.TITLE}>{t("source.issues")}</h2>
        <span className="text-faint">{issues.length}</span>
      </div>
      {issues.map((issue) => (
        <IssueLine key={issue.id} issue={issue} href={view.issueLink(issue)} />
      ))}
      {issues.length === 0 && (
        <Empty icon={CircleCheck} title={t("issues.none")}>
          {t("source.noIssues")}
        </Empty>
      )}
      {coverage && (
        <>
          <div className={`${CardLooks.HEADER} border-t`}>
            <h2 className={CardLooks.TITLE}>{t("term.coverage")}</h2>
            <span className="tabular-nums">{format.percent(ReportFacts.lineCoverage(file))}</span>
          </div>
          <CardBody className="text-[13px] text-muted">
            {t(coverage.notInReports ? "source.coverageNotInReports" : "source.coverage", {
              covered: coverage.coveredLines.length,
              uncovered: coverage.uncoveredLines.length,
              partial: t("source.partialLines", { count: coverage.partialLines.length }),
            })}
          </CardBody>
        </>
      )}
    </Card>
  );
}
