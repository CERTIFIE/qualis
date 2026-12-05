import Link from "next/link";
import { Gauge } from "@/components/icons";
import { HistoryChart, type HistoryPoint } from "@/components/HistoryChart";
import { CardHeader } from "@/components/common/CardHeader";
import { Empty } from "@/components/common/Empty";
import { HISTORY_TABS, type HistoryMetric, type OverviewCardProps } from "./model";

/** Activity card: the history chart of the project. */
export function ActivityCard({ history, links, historyMetric }: { history: HistoryPoint[]; links: OverviewCardProps["links"]; historyMetric?: string | undefined }) {
  const hm: HistoryMetric = historyMetric && historyMetric in HISTORY_TABS ? (historyMetric as HistoryMetric) : "issues";

  return (
    <div className="card">
      <CardHeader
        title="Activity"
        subtitle={history.length > 1 ? `Last ${Math.min(history.length, 30)} analyses; the dot marks this one` : "Analyses of this project over time"}
        action={
          history.length > 0 && (
            <div className="seg" role="group" aria-label="History metric">
              {(Object.keys(HISTORY_TABS) as HistoryMetric[]).map((k) => (
                <Link key={k} href={links.self({ hm: k })} aria-current={k === hm ? "true" : undefined} scroll={false}>
                  {HISTORY_TABS[k]}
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
          <Empty icon={Gauge} title="One analysis so far">
            The history chart appears with the second report of this project. Every <code>report.json</code> in the project folder is one point.
          </Empty>
        )}
      </div>
    </div>
  );
}
