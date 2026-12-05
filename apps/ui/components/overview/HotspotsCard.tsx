import { useTranslations } from "next-intl";
import Link from "next/link";
import { Gauge } from "@/components/icons";
import { CardHeader } from "@/components/common/CardHeader";
import { Empty } from "@/components/common/Empty";
import { HOTSPOT_TABS, type HotspotTab, type OverviewCardProps } from "./model";

/** Hotspots card: the functions to look at first, by the selected metric. */
export function HotspotsCard({ report, links, hotspot }: Omit<OverviewCardProps, "isNew"> & { hotspot?: string | undefined }) {
  const t = useTranslations("overview.hotspots");
  const o = report.measures.overall;
  const hsTab: HotspotTab = hotspot && HOTSPOT_TABS.includes(hotspot as HotspotTab) ? (hotspot as HotspotTab) : "complexity";
  const hsList = o.hotspots[hsTab];
  const hsMax = Math.max(1, ...hsList.map((h) => h.value));

  return (
    <div className="card">
      <CardHeader
        title={t("title")}
        docs={{ href: "/docs/metrics#hotspots", label: t("docs") }}
        subtitle={t("subtitle")}
        action={
          <div className="seg" role="group" aria-label={t("metric")}>
            {HOTSPOT_TABS.map((k) => (
              <Link key={k} href={links.self({ hs: k })} aria-current={k === hsTab ? "true" : undefined} scroll={false}>
                {t(`tabs.${k}`)}
              </Link>
            ))}
          </div>
        }
      />
      {hsList.length ? (
        <ul className="hs">
          {hsList.map((h, i) => {
            const body = (
              <>
                <span className="rank">{i + 1}</span>
                <div className="min-w-0">
                  <div className="fn">{h.name}</div>
                  <div className="pth" title={h.path}>
                    <bdi>
                      {h.path}:{h.startLine}
                    </bdi>
                  </div>
                </div>
                <div className="val">
                  <span className="bar">
                    <i style={{ width: `${hsTab === "maintainabilityIndex" ? h.value : (h.value / hsMax) * 100}%` }} />
                  </span>
                  {h.value}
                </div>
              </>
            );

            return <li key={`${h.path}:${h.startLine}:${i}`}>{links.file ? <Link href={links.file(h.path, h.startLine)}>{body}</Link> : <a>{body}</a>}</li>;
          })}
        </ul>
      ) : (
        <Empty icon={Gauge} title={t("noDataTitle")}>{t("noData")}</Empty>
      )}
    </div>
  );
}
