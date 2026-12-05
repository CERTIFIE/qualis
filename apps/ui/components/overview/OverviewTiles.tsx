import { useTranslations } from "next-intl";
import { Code, GitBranch, Hourglass, Bug, Target } from "@/components/icons";
import { type HistoryPoint } from "@/components/HistoryChart";
import { CoverageMeter } from "@/components/CoverageMeter";
import { DebtMeter } from "@/components/DebtMeter";
import { Tile } from "@/components/common/Tile";
import { deltaLabel } from "@/lib/derive";
import { fDebt, fInt, fPct } from "@/lib/format";
import { newQuery, scopeMeasures, type OverviewCardProps } from "./model";

/** The four tiles at the top of the overview: issues, debt, coverage and size. */
export function OverviewTiles({ report, isNew, links, history }: OverviewCardProps & { history: HistoryPoint[] }) {
  const t = useTranslations("overview.tiles");
  const o = report.measures.overall;
  const nc = report.measures.newCode;
  const gate = report.qualityGate;
  const m = scopeMeasures(report, isNew);
  const nq = newQuery(isNew);
  const prev = history.length > 1 ? history[history.length - 2] : undefined;
  const series = (key: "issues" | "debt" | "coverage" | "loc") => (history.length ? history.map((h) => ({ date: h.finishedAt, value: Number(h[key] ?? 0) })) : undefined);
  const cov = m.coverage;
  // The quality-gate coverage target of this scope (or of any scope), drawn as a tick on the coverage bar.
  const coverageCondition = gate.conditions.find((c) => c.metric === "coverage" && c.scope === (isNew ? "new" : "overall")) ?? gate.conditions.find((c) => c.metric === "coverage");
  const coverageTarget = typeof coverageCondition?.threshold === "number" ? coverageCondition.threshold : null;
  const coverageDelta = !isNew && o.coverage?.coverage != null ? deltaLabel(o.coverage.coverage, prev?.coverage ?? undefined, false, (v) => t("points", { value: v.toFixed(1) })) : null;
  const coverageSub = !cov
    ? t("noCoverage")
    : coverageTarget !== null || coverageDelta
      ? [coverageTarget !== null ? t("target", { target: coverageTarget }) : null, coverageDelta?.text].filter(Boolean).join(" · ")
      : t("lineBranch", { line: fPct(cov.lineCoverage), branch: fPct(cov.branchCoverage) });

  return (
    <div className="cards g4">
      <Tile
        icon={Bug}
        label={isNew ? t("newIssues") : t("issues")}
        value={fInt(m.issues.total)}
        sub={t("bugsAndVulnerabilities", { count: fInt(m.issues.bugs + m.issues.vulnerabilities) })}
        {...(links.issues ? { href: links.issues(isNew ? "new=1" : "") } : {})}
        {...(!isNew ? { delta: deltaLabel(o.issues.total, prev?.issues, true, fInt), trend: series("issues"), trendFormat: "int" as const, better: "lower" as const } : {})}
      />
      <Tile
        icon={Hourglass}
        label={t("debt")}
        value={fDebt(m.technicalDebtMinutes)}
        sub={t("debtRatio", { ratio: fPct(m.debtRatio, 2) })}
        {...(links.issues ? { href: links.issues(`type=code-smell${nq}`) } : {})}
        visual={<DebtMeter ratio={m.debtRatio} rating={m.ratings.maintainability} />}
        {...(!isNew ? { delta: deltaLabel(o.technicalDebtMinutes, prev?.debt, true, fDebt) } : {})}
      />
      <Tile
        icon={Target}
        label={isNew ? t("newCoverage") : t("coverage")}
        value={
          cov?.coverage != null ? (
            <>
              {cov.coverage.toFixed(1)}
              <small>%</small>
            </>
          ) : (
            "—"
          )
        }
        sub={coverageSub}
        {...(cov?.coverage != null ? { visual: <CoverageMeter coverage={cov.coverage} line={cov.lineCoverage} branch={cov.branchCoverage} target={coverageTarget} /> } : {})}
      />
      {isNew && nc ? (
        <Tile icon={GitBranch} label={t("newLines")} value={fInt(nc.lines)} sub={t("linesOfCodeCount", { count: fInt(nc.ncloc) })} />
      ) : (
        <Tile
          icon={Code}
          label={t("linesOfCode")}
          value={fInt(o.ncloc)}
          sub={t("filesFunctions", { files: fInt(o.files), functions: fInt(o.functions) })}
          {...(links.code ? { href: links.code } : {})}
          delta={deltaLabel(o.ncloc, prev?.loc, false, fInt)}
          {...(series("loc") ? { trend: series("loc"), trendFormat: "int" as const } : {})}
        />
      )}
    </div>
  );
}
