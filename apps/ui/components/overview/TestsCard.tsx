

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
  const tests = report.measures.overall.tests;

  return (
    <div className="card">
      <CardHeader title="Tests" subtitle="JUnit XML or TRX reports" docs={{ href: "/docs/coverage-and-tests#tests", label: "How test reports are read" }} action={tests ? <StatusBadge status={tests.failed + tests.errors > 0 ? "failed" : "passed"} label={tests.failed + tests.errors > 0 ? `${tests.failed + tests.errors} failing` : "All passing"} /> : <StatusBadge status="no-data" />} />
      {tests ? (
        <div className="card-bd">
          <div className="grid grid-cols-3 gap-3.5">
            <div className="mstat"><div className="l">Tests</div><div className="v">{fInt(tests.total)}</div><div className="s">{fSeconds(tests.durationMs)}</div></div>
            <div className="mstat"><div className="l">Success</div><div className="v">{fPct(tests.successDensity)}</div><div className="s">{fInt(tests.passed)} passed</div></div>
            <div className="mstat"><div className="l">Failed</div><div className="v">{fInt(tests.failed + tests.errors)}</div><div className="s">{fInt(tests.skipped)} skipped</div></div>
          </div>
          <div className="mt-4">
            <Stack
              label="Tests by result"
              total={tests.total}
              rows={[
                { key: "passed", label: "Passed", text: "Passed", value: tests.passed, color: "#8aa83a" },
                { key: "failed", label: "Failed", text: "Failed", value: tests.failed, color: "#a32d2d" },
                { key: "errors", label: "Errors", text: "Errors", value: tests.errors, color: "#d08040" },
                { key: "skipped", label: "Skipped", text: "Skipped", value: tests.skipped, color: "#dcdad2" },
              ]}
            />
          </div>
        </div>
      ) : (
        <Empty icon={FlaskConical} title={missingTitle("tests", report.analysis.missingData?.tests)}>
          <MissingDataHint data={report.analysis.missingData?.tests}>
            Qualis reads the reports your test runner produces. Add <code>tests.reports</code> or <code>--tests &quot;**/junit.xml&quot;</code> to see totals, failures and durations.
          </MissingDataHint>{" "}
          <i>Test failures</i> reports no data until then.
        </Empty>
      )}
    </div>
  );
}
