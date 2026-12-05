import { useTranslations } from "next-intl";
import { Gauge } from "@/components/icons";
import { CardHeader } from "@/components/common/CardHeader";
import { Empty } from "@/components/common/Empty";
import { Stack } from "@/components/common/Stack";
import { fInt, fPct } from "@/lib/format";
import { type OverviewCardProps } from "./model";

/** Size and complexity card: lines, complexity and the distribution of the functions. */
export function ComplexityCard({ report, isNew }: Omit<OverviewCardProps, "links">) {
  const t = useTranslations("overview.complexity");
  const o = report.measures.overall;
  const fs = o.functionStats;
  const cd = fs.complexityDistribution;
  const md = fs.maintainabilityDistribution;

  return (
    <div className="card">
      <CardHeader title={t("title")} docs={{ href: "/docs/metrics", label: t("docs") }} subtitle={isNew ? t("overallCode") : t("subtitle", { files: fInt(o.files), functions: fInt(o.functions), classes: fInt(o.classes) })} />
      <div className="card-bd">
        <div className="mb-[22px] grid grid-cols-3 gap-3.5">
          <div className="mstat"><div className="l">{t("linesOfCode")}</div><div className="v">{fInt(o.ncloc)}</div><div className="s">{t("comments", { pct: fPct(o.commentLinesDensity) })}</div></div>
          <div className="mstat"><div className="l">{t("cyclomatic")}</div><div className="v">{fInt(o.complexity)}</div><div className="s">{t("density", { density: o.complexityDensity, average: fs.averageComplexity })}</div></div>
          <div className="mstat"><div className="l">{t("cognitive")}</div><div className="v">{fInt(o.cognitiveComplexity)}</div><div className="s">{t("maxCognitive", { max: fs.maxCognitiveComplexity })}</div></div>
        </div>
        <div className="grid gap-7 md:grid-cols-2">
          <div>
            <div className="sec-label">{t("byComplexity")}</div>
            <Stack
              label={t("byComplexityLabel")}
              total={fs.count}
              rows={[
                { key: "low", label: <>{t("low")} <span className="muted">1–10</span></>, text: t("low"), value: cd.low, color: "#8aa83a" },
                { key: "moderate", label: <>{t("moderate")} <span className="muted">11–20</span></>, text: t("moderate"), value: cd.moderate, color: "#d9b04a" },
                { key: "high", label: <>{t("high")} <span className="muted">21–50</span></>, text: t("high"), value: cd.high, color: "#d08040" },
                { key: "veryHigh", label: <>{t("veryHigh")} <span className="muted">&gt;50</span></>, text: t("veryHigh"), value: cd.veryHigh, color: "#a32d2d" },
              ]}
            />
          </div>
          <div>
            <div className="sec-label">{t("maintainability")}{fs.averageMaintainabilityIndex !== null && ` · ${t("average", { value: fs.averageMaintainabilityIndex })}`}</div>
            {md ? (
              <Stack
                label={t("byMaintainabilityLabel")}
                total={fs.count}
                rows={[
                  { key: "high", label: <>{t("high")} <span className="muted">20–100</span></>, text: t("high"), value: md.high, color: "#8aa83a" },
                  { key: "moderate", label: <>{t("moderate")} <span className="muted">10–19</span></>, text: t("moderate"), value: md.moderate, color: "#d9b04a" },
                  { key: "low", label: <>{t("low")} <span className="muted">0–9</span></>, text: t("low"), value: md.low, color: "#a32d2d" },
                ]}
              />
            ) : (
              <Empty icon={Gauge} title={t("noHalsteadTitle")}>{t("noHalstead")}</Empty>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
