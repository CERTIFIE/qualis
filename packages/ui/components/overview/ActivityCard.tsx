import { Card } from "@/components/shared/Card";
import { CardBody } from "@/components/shared/CardBody";
import { HistoryChart } from "@/components/charts/HistoryChart";
import { Gauge } from "@/lib/icons";
import { CardHeader } from "@/components/shared/CardHeader";
import { Empty } from "@/components/shared/Empty";
import { HistoryMetrics } from "@/lib/history-metrics";
import type { OverviewView } from "@/lib/overview-view";
import { SegmentedLinks } from "@/components/shared/SegmentedLinks";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

/** The history of the project up to this analysis, by the metric of the address. */
export function ActivityCard({ view }: { view: OverviewView }) {
  const { t } = useI18n();
  const { history, query } = view;
  const metric = HistoryMetrics.named(query.hm);
  const labels = Object.fromEntries(HistoryMetrics.NAMES.map((name) => [name, t(`history.${name}`)]));

  if (!history.length) {
    return (
      <Card>
        <CardHeader title={t("history.activity")} subtitle={t("history.overTime")} />
        <CardBody>
          <Empty icon={Gauge} title={t("history.one")}>
            <Rich message="history.oneHint" />
          </Empty>
        </CardBody>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader
        title={t("history.activity")}
        subtitle={
          history.length > 1 ? t("history.last", { count: Math.min(history.length, 30) }) : t("history.overTime")
        }
        action={
          <SegmentedLinks
            label={t("history.metric")}
            options={labels}
            current={metric}
            hrefOf={(key) => view.self({ hm: key })}
          />
        }
      />
      <CardBody>
        <HistoryChart points={history} metric={metric} />
      </CardBody>
    </Card>
  );
}
