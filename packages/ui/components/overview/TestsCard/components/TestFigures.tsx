import type { TestMeasures } from "@qualis/schema";
import { CardBody } from "@/components/shared/CardBody";
import { Stack } from "@/components/shared/Stack";
import { Stat } from "../../Stat";
import { useI18n } from "#i18n";

const row = (label: string, value: number, color: string) => ({ key: label, label, text: label, value, color });

/** The totals of the tests, and how they went. */
export function TestFigures({ tests }: { tests: TestMeasures }) {
  const { t, format } = useI18n();

  return (
    <CardBody>
      <div className="grid grid-cols-3 gap-3.5">
        <Stat label={t("tests.tests")} value={format.integer(tests.total)}>
          {format.seconds(tests.durationMs)}
        </Stat>
        <Stat label={t("tests.success")} value={format.percent(tests.successDensity)}>
          {t("tests.countPassed", { count: tests.passed })}
        </Stat>
        <Stat label={t("tests.failed")} value={format.integer(tests.failed + tests.errors)}>
          {t("tests.countSkipped", { count: tests.skipped })}
        </Stat>
      </div>
      <div className="mt-4">
        <Stack
          label={t("tests.byResult")}
          total={tests.total}
          rows={[
            row(t("tests.passed"), tests.passed, "bg-(--r-b)"),
            row(t("tests.failed"), tests.failed, "bg-danger"),
            row(t("tests.errors"), tests.errors, "bg-(--r-d)"),
            row(t("tests.skipped"), tests.skipped, "bg-fill-faint"),
          ]}
        />
      </div>
    </CardBody>
  );
}
