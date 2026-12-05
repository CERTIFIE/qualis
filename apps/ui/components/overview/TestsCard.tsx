import { useTranslations } from "next-intl";
import { FlaskConical } from "@/components/icons";
import { CardHeader } from "@/components/common/CardHeader";
import { Empty } from "@/components/common/Empty";
import { Stack } from "@/components/common/Stack";
import { StatusBadge } from "@/components/common/StatusBadge";
import { fInt, fPct, fSeconds } from "@/lib/format";
import { MissingDataHint } from "./MissingDataHint";
import { missingTitle, type OverviewCardProps } from "./model";

/** Tests card: totals, failures and durations from the test reports. */
export function TestsCard({ report }: { report: OverviewCardProps["report"] }) {
  const t = useTranslations("overview");
  const tests = report.measures.overall.tests;

  return (
    <div className="card">
      <CardHeader title={t("tests.title")} subtitle={t("tests.subtitle")} docs={{ href: "/docs/coverage-and-tests#tests", label: t("tests.docs") }} action={tests ? <StatusBadge status={tests.failed + tests.errors > 0 ? "failed" : "passed"} label={tests.failed + tests.errors > 0 ? t("tests.failing", { count: tests.failed + tests.errors }) : t("tests.allPassing")} /> : <StatusBadge status="no-data" />} />
      {tests ? (
        <div className="card-bd">
          <div className="grid grid-cols-3 gap-3.5">
            <div className="mstat"><div className="l">{t("tests.title")}</div><div className="v">{fInt(tests.total)}</div><div className="s">{fSeconds(tests.durationMs)}</div></div>
            <div className="mstat"><div className="l">{t("tests.success")}</div><div className="v">{fPct(tests.successDensity)}</div><div className="s">{t("tests.passedCount", { count: fInt(tests.passed) })}</div></div>
            <div className="mstat"><div className="l">{t("tests.failed")}</div><div className="v">{fInt(tests.failed + tests.errors)}</div><div className="s">{t("tests.skippedCount", { count: fInt(tests.skipped) })}</div></div>
          </div>
          <div className="mt-4">
            <Stack
              label={t("tests.byResult")}
              total={tests.total}
              rows={[
                { key: "passed", label: t("tests.passed"), text: t("tests.passed"), value: tests.passed, color: "#8aa83a" },
                { key: "failed", label: t("tests.failed"), text: t("tests.failed"), value: tests.failed, color: "#a32d2d" },
                { key: "errors", label: t("tests.errors"), text: t("tests.errors"), value: tests.errors, color: "#d08040" },
                { key: "skipped", label: t("tests.skipped"), text: t("tests.skipped"), value: tests.skipped, color: "#dcdad2" },
              ]}
            />
          </div>
        </div>
      ) : (
        <Empty icon={FlaskConical} title={missingTitle("tests", report.analysis.missingData?.tests, t)}>
          <MissingDataHint data={report.analysis.missingData?.tests}>
            {t.rich("tests.howTo", { code: (chunks) => <code>{chunks}</code> })}
          </MissingDataHint>{" "}
          {t.rich("tests.untilThen", { i: (chunks) => <i>{chunks}</i> })}
        </Empty>
      )}
    </div>
  );
}
