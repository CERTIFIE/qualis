import { Card } from "@/components/shared/Card";
import { CardBody } from "@/components/shared/CardBody";
import { CardHeader } from "@/components/shared/CardHeader";
import type { OverviewView } from "@/lib/overview-view";
import { FunctionStacks } from "./components/FunctionStacks";
import { Stat } from "../Stat";
import { useI18n } from "#i18n";

/** Size and complexity of all the code, also when new code is shown. */
export function ComplexityCard({ view: { overall, isNew } }: { view: OverviewView }) {
  const { t, format } = useI18n();
  const { functionStats: functions } = overall;
  const size = [
    t("count.files", { count: overall.files }),
    t("count.functions", { count: overall.functions }),
    t("count.classes", { count: overall.classes }),
  ];

  return (
    <Card>
      <CardHeader
        title={t("complexity.title")}
        docs={{ href: "/docs/metrics", label: t("help.metrics") }}
        subtitle={isNew ? t("term.overallCode") : size.join(" · ")}
      />
      <CardBody>
        <div className="mb-[22px] grid grid-cols-3 gap-3.5">
          <Stat label={t("term.linesOfCode")} value={format.integer(overall.ncloc)}>
            {t("complexity.comments", { density: format.percent(overall.commentLinesDensity) })}
          </Stat>
          <Stat label={t("complexity.cyclomatic")} value={format.integer(overall.complexity)}>
            {t("complexity.density", { density: overall.complexityDensity, average: functions.averageComplexity })}
          </Stat>
          <Stat label={t("complexity.cognitive")} value={format.integer(overall.cognitiveComplexity)}>
            {t("complexity.max", { max: functions.maxCognitiveComplexity })}
          </Stat>
        </div>
        <FunctionStacks functions={functions} />
      </CardBody>
    </Card>
  );
}
