import type { FunctionStatistics } from "@qualis/schema";
import { SectionLabel } from "@/components/shared/SectionLabel";
import { Gauge } from "@/lib/icons";
import { Empty } from "@/components/shared/Empty";
import { Stack } from "@/components/shared/Stack";
import type { StackRow } from "@/components/shared/types/stack-row";
import { useI18n } from "#i18n";

const COLOR = { good: "bg-(--r-b)", fair: "bg-(--r-c)", poor: "bg-(--r-d)", bad: "bg-(--r-e)" } as const;

/** The functions whose metric is in a range. */
function row(text: string, range: string, value: number, color: keyof typeof COLOR): StackRow {
  return {
    key: text,
    label: (
      <>
        {text} <span className="text-faint">{range}</span>
      </>
    ),
    text,
    value,
    color: COLOR[color],
  };
}

/** The functions by cyclomatic complexity and by maintainability index. */
export function FunctionStacks({ functions }: { functions: FunctionStatistics }) {
  const { t } = useI18n();
  const { complexityDistribution: complexity, maintainabilityDistribution: maintainability } = functions;
  const average = functions.averageMaintainabilityIndex;

  return (
    <div className="grid gap-7 md:grid-cols-2">
      <div>
        <SectionLabel>{t("complexity.byComplexity")}</SectionLabel>
        <Stack
          label={t("complexity.byCyclomatic")}
          total={functions.count}
          rows={[
            row(t("complexity.low"), "1–10", complexity.low, "good"),
            row(t("complexity.moderate"), "11–20", complexity.moderate, "fair"),
            row(t("complexity.high"), "21–50", complexity.high, "poor"),
            row(t("complexity.veryHigh"), ">50", complexity.veryHigh, "bad"),
          ]}
        />
      </div>
      <div>
        <SectionLabel>
          {average === null ? t("term.maintainabilityIndex") : t("complexity.averageIndex", { average })}
        </SectionLabel>
        {maintainability ? (
          <Stack
            label={t("complexity.byIndex")}
            total={functions.count}
            rows={[
              row(t("complexity.high"), "20–100", maintainability.high, "good"),
              row(t("complexity.moderate"), "10–19", maintainability.moderate, "fair"),
              row(t("complexity.low"), "0–9", maintainability.low, "bad"),
            ]}
          />
        ) : (
          <Empty icon={Gauge} title={t("complexity.noHalstead")}>
            {t("complexity.noHalsteadHint")}
          </Empty>
        )}
      </div>
    </div>
  );
}
