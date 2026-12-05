import { useTranslations } from "next-intl";
import Link from "next/link";
import { Gauge } from "@/components/icons";
import { HistoryChart, type HistoryPoint } from "@/components/HistoryChart";
import { CardHeader } from "@/components/common/CardHeader";
import { Empty } from "@/components/common/Empty";
import { HISTORY_TABS, type HistoryMetric, type OverviewCardProps } from "./model";

/** Activity card: the history chart of the project. */
export function ActivityCard({ history, links, historyMetric }: { history: HistoryPoint[]; links: OverviewCardProps["links"]; historyMetric?: string | undefined }) {
  const t = useTranslations("overview.history");
  const hm: HistoryMetric = historyMetric && HISTORY_TABS.includes(historyMetric as HistoryMetric) ? (historyMetric as HistoryMetric) : "issues";

  return (
    <div className="card">
      <CardHeader
        title={t("title")}
        subtitle={history.length > 1 ? t("last", { count: Math.min(history.length, 30) }) : t("subtitle")}
        action={
          history.length > 0 && (
            <div className="seg" role="group" aria-label={t("metric")}>
              {HISTORY_TABS.map((k) => (
                <Link key={k} href={links.self({ hm: k })} aria-current={k === hm ? "true" : undefined} scroll={false}>
                  {t(`tabs.${k}`)}
                </Link>
              ))}
            </div>
          )
        }
      />
      <div className="card-bd">
        {history.length > 0 ? (
          <HistoryChart points={history} metric={hm} />
        ) : (
          <Empty icon={Gauge} title={t("oneTitle")}>
            {t.rich("one", { code: (chunks) => <code>{chunks}</code> })}
          </Empty>
        )}
      </div>
    </div>
  );
}
