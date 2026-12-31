import type { Report } from "@qualis/schema";
import { Facts } from "@/components/shared/Facts";
import { Card } from "@/components/shared/Card";
import { CardBody } from "@/components/shared/CardBody";
import { Chip } from "@/components/shared/Chip";
import { SectionLabel } from "@/components/shared/SectionLabel";
import { CardHeader } from "@/components/shared/CardHeader";
import { Diagnostics } from "./components/Diagnostics";
import { Languages } from "./components/Languages";
import { useI18n } from "#i18n";

/** How the analysis was made: languages, plugins, duration, messages. */
export function AnalysisCard({ report }: { report: Report }) {
  const { t, format } = useI18n();
  const { analysis, tool, measures } = report;
  const { testCode } = measures.overall;

  return (
    <Card>
      <CardHeader
        title={t("term.analysis")}
        subtitle={<span className="font-mono no-ligatures text-[11.5px]">{analysis.id}</span>}
      />
      <CardBody>
        <SectionLabel>{t("analysis.languages")}</SectionLabel>
        <Languages report={report} />
        <Facts className="mt-4">
          {testCode && testCode.files > 0 && (
            <div>
              <dt>{t("analysis.testCode")}</dt>
              <dd>
                {t("count.linesOfCode", { count: testCode.ncloc })} · {t("count.files", { count: testCode.files })}{" "}
                <span className="text-xs text-faint">{t("analysis.notMeasured")}</span>
              </dd>
            </div>
          )}
          <div>
            <dt>{t("analysis.plugins")}</dt>
            <dd className="flex flex-wrap gap-1.5">
              {tool.plugins.map((p) => (
                <Chip key={p.id} title={`${p.kind} · ${p.transport}`}>
                  {p.name} <span className="text-faint">{p.version}</span>
                </Chip>
              ))}
            </dd>
          </div>
          <div>
            <dt>{t("analysis.started")}</dt>
            <dd>
              {format.date(analysis.startedAt)} · {format.seconds(analysis.durationMs)}
            </dd>
          </div>
          <div>
            <dt>{t("analysis.schema")}</dt>
            <dd>
              {report.schemaVersion} · Qualis {tool.version}
            </dd>
          </div>
          <div>
            <dt>{t("analysis.diagnostics")}</dt>
            <dd>
              <Diagnostics diagnostics={report.diagnostics} />
            </dd>
          </div>
        </Facts>
      </CardBody>
    </Card>
  );
}
