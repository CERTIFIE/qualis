import { Card } from "@/components/shared/Card";
import { Gauge } from "@/lib/icons";
import { CardHeader } from "@/components/shared/CardHeader";
import { Empty } from "@/components/shared/Empty";
import type { OverviewView } from "@/lib/overview-view";
import { SegmentedLinks } from "@/components/shared/SegmentedLinks";
import { HotspotRow } from "./components/HotspotRow";
import { useI18n } from "#i18n";
import type { UiKey } from "@/lib/i18n/i18n";

const METRICS = {
  complexity: "complexity.cyclomatic",
  cognitiveComplexity: "complexity.cognitive",
  maintainabilityIndex: "complexity.lowestIndex",
} as const satisfies Record<string, UiKey>;

const isMetric = (name: string): name is keyof typeof METRICS => Object.hasOwn(METRICS, name);

/** The functions to look at first, by the metric of the address. */
export function HotspotsCard({ view }: { view: OverviewView }) {
  const { t } = useI18n();
  const { hs = "" } = view.query;
  const metric = isMetric(hs) ? hs : "complexity";
  const labels = Object.fromEntries(Object.entries(METRICS).map(([name, key]) => [name, t(key)]));
  const hotspots = view.overall.hotspots[metric];
  // The index goes from 0 to 100 already; the other metrics have no limit.
  const full = metric === "maintainabilityIndex" ? 100 : Math.max(1, ...hotspots.map((h) => h.value));

  return (
    <Card>
      <CardHeader
        title={t("hotspots.title")}
        docs={{ href: "/docs/metrics#hotspots", label: t("help.hotspots") }}
        subtitle={t("hotspots.subtitle")}
        action={
          <SegmentedLinks
            label={t("hotspots.metric")}
            options={labels}
            current={metric}
            hrefOf={(key) => view.self({ hs: key })}
          />
        }
      />
      {hotspots.length ? (
        <ul>
          {hotspots.map((hotspot, i) => (
            <HotspotRow
              key={`${hotspot.path}:${hotspot.startLine}:${hotspot.name}`}
              hotspot={hotspot}
              rank={i + 1}
              share={(hotspot.value / full) * 100}
              href={view.fileLink(hotspot.path, hotspot.startLine)}
            />
          ))}
        </ul>
      ) : (
        <Empty icon={Gauge} title={t("hotspots.none")}>
          {t("hotspots.noneHint")}
        </Empty>
      )}
    </Card>
  );
}
