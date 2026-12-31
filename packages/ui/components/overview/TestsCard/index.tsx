import type { Report, TestMeasures } from "@qualis/schema";
import { Card } from "@/components/shared/Card";
import { FlaskConical } from "@/lib/icons";
import { CardHeader } from "@/components/shared/CardHeader";
import { Empty } from "@/components/shared/Empty";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { MissingDataTitle } from "../lib/missing-data-title";
import { MissingDataHint } from "../MissingDataHint";
import { TestFigures } from "./components/TestFigures";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";
import type { I18n } from "@/lib/i18n/i18n";

function statusOf(tests: TestMeasures | null, { t }: I18n) {
  if (!tests) {
    return <StatusBadge status="no-data" />;
  }

  const failing = tests.failed + tests.errors;

  return failing > 0 ? (
    <StatusBadge status="failed" label={t("tests.failing", { count: failing })} />
  ) : (
    <StatusBadge status="passed" label={t("tests.allPassing")} />
  );
}

/** The tests of the whole project, also when new code is shown. */
export function TestsCard({ report }: { report: Report }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { tests } = report.measures.overall;
  const missing = report.analysis.missingData?.tests;

  return (
    <Card>
      <CardHeader
        title={t("tests.tests")}
        subtitle={t("tests.subtitle")}
        docs={{ href: "/docs/coverage-and-tests#tests", label: t("help.tests") }}
        action={statusOf(tests, i18n)}
      />
      {tests ? (
        <TestFigures tests={tests} />
      ) : (
        <Empty icon={FlaskConical} title={t(MissingDataTitle.of("tests", missing))}>
          <MissingDataHint data={missing}>
            <Rich message="tests.addReports" />
          </MissingDataHint>{" "}
          <Rich message="tests.untilThen" />
        </Empty>
      )}
    </Card>
  );
}
