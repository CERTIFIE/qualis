

import { Gauge } from "@/components/icons";
import { CardHeader } from "@/components/common/CardHeader";
import { Empty } from "@/components/common/Empty";
import { Stack } from "@/components/common/Stack";
import { fInt, fPct } from "@/lib/format";
import { type OverviewCardProps } from "./model";

/** Size and complexity card: lines, complexity and the distribution of the functions. */
export function ComplexityCard({ report, isNew }: Omit<OverviewCardProps, "links">) {
  const o = report.measures.overall;
  const fs = o.functionStats;
  const cd = fs.complexityDistribution;
  const md = fs.maintainabilityDistribution;

  return (
    <div className="card">
      <CardHeader title="Size and complexity" docs={{ href: "/docs/metrics", label: "How the metrics are computed" }} subtitle={isNew ? "Overall code" : `${fInt(o.files)} files · ${fInt(o.functions)} functions · ${fInt(o.classes)} classes`} />
      <div className="card-bd">
        <div className="mb-[22px] grid grid-cols-3 gap-3.5">
          <div className="mstat"><div className="l">Lines of code</div><div className="v">{fInt(o.ncloc)}</div><div className="s">{fPct(o.commentLinesDensity)} comments</div></div>
          <div className="mstat"><div className="l">Cyclomatic</div><div className="v">{fInt(o.complexity)}</div><div className="s">{o.complexityDensity} / 1k LOC · avg {fs.averageComplexity}</div></div>
          <div className="mstat"><div className="l">Cognitive</div><div className="v">{fInt(o.cognitiveComplexity)}</div><div className="s">max {fs.maxCognitiveComplexity} in one function</div></div>
        </div>
        <div className="grid gap-7 md:grid-cols-2">
          <div>
            <div className="sec-label">Functions by complexity</div>
            <Stack
              label="Functions by cyclomatic complexity"
              total={fs.count}
              rows={[
                { key: "low", label: <>Low <span className="muted">1–10</span></>, text: "Low", value: cd.low, color: "#8aa83a" },
                { key: "moderate", label: <>Moderate <span className="muted">11–20</span></>, text: "Moderate", value: cd.moderate, color: "#d9b04a" },
                { key: "high", label: <>High <span className="muted">21–50</span></>, text: "High", value: cd.high, color: "#d08040" },
                { key: "veryHigh", label: <>Very high <span className="muted">&gt;50</span></>, text: "Very high", value: cd.veryHigh, color: "#a32d2d" },
              ]}
            />
          </div>
          <div>
            <div className="sec-label">Maintainability index{fs.averageMaintainabilityIndex !== null && ` · avg ${fs.averageMaintainabilityIndex}`}</div>
            {md ? (
              <Stack
                label="Functions by maintainability index"
                total={fs.count}
                rows={[
                  { key: "high", label: <>High <span className="muted">20–100</span></>, text: "High", value: md.high, color: "#8aa83a" },
                  { key: "moderate", label: <>Moderate <span className="muted">10–19</span></>, text: "Moderate", value: md.moderate, color: "#d9b04a" },
                  { key: "low", label: <>Low <span className="muted">0–9</span></>, text: "Low", value: md.low, color: "#a32d2d" },
                ]}
              />
            ) : (
              <Empty icon={Gauge} title="No Halstead data">No plugin provided Halstead counts.</Empty>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
