import { useTranslations } from "next-intl";
import Link from "next/link";
import { FavButton } from "@/components/favorites/FavButton";
import { FavMark } from "@/components/favorites/FavMark";
import { CircleX, Clock, Folders, Info } from "@/components/icons";
import { TrendChart } from "@/components/TrendChart";
import { fAgo, fInt } from "@/lib/format";
import { aggregateSolution } from "@/lib/solutions";
import { memberOf, type ProjectView, type SolutionView } from "@/lib/store";
import { SolutionStaleChip } from "./SolutionStaleChip";
import { FolderFoot } from "./FolderFoot";
import { Metrics } from "./Metrics";
import { GateSummaryBadge } from "./GateSummaryBadge";
import { SolutionAvatar } from "./SolutionAvatar";
import { solutionHref } from "@/lib/cards";

/** A solution: combined metrics of its projects, the count of their gates, its projects as chips. */
export function SolutionCard({ solution, projects }: { solution: SolutionView; projects: ProjectView[] }) {
  const t = useTranslations("cards.solution");
  const tf = useTranslations("format");
  const members = projects.filter((p) => solution.projects.includes(p.key));
  const m = aggregateSolution(members.map(memberOf));
  const status = (p: ProjectView) => (!p.analyses[0] ? "nd" : p.analyses[0].gate === "failed" ? "fail" : "ok");
  const chips = [...members].sort((a, b) => Number(status(b) === "fail") - Number(status(a) === "fail"));

  return (
    // Two sheets behind the card: a solution is a pile of projects.
    <div className="sol-stack">
      <i className="sol-sheet back" aria-hidden />
      <i className="sol-sheet mid" aria-hidden />
      <div className="card pcard sol">
        <Link href={solutionHref(solution.id)} className="pcard-main">
          <div className="pcard-hd">
            <SolutionAvatar />
            <div className="min-w-0 flex-1">
              <div className="nm">{solution.name}</div>
              <div className="key">
                <span>
                  <span className="sol-tag">{t("tag")}</span>
                  {` · ${t("projects", { count: m.projects })}`}
                  {m.analysed < m.projects && ` · ${t("notAnalysed", { count: m.projects - m.analysed })}`}
                  {` · ${t("analyses", { count: m.analyses, value: fInt(m.analyses) })}`}
                </span>
              </div>
            </div>
            <span className="flex flex-col items-end gap-1">
              <GateSummaryBadge gate={m.gate} />
            </span>
          </div>
          {m.gate.failed.length > 0 && (
            <div className="sol-fail">
              <CircleX aria-hidden />
              <span>
                {t("failing")}{" "}
                {m.gate.failed.map((f, i) => (
                  <span key={f.key}>
                    {i > 0 && ", "}
                    <b>{f.name}</b>
                  </span>
                ))}
              </span>
            </div>
          )}
          {m.ratings && (
            <>
              <Metrics coverage={m.coverage} issues={m.issues} duplication={m.duplication} ncloc={m.ncloc} ratings={m.ratings} coverageLabel={t("coverage", { value: m.coverage?.toFixed(1) ?? "" })} />
              <div className="pcard-note">
                <Info aria-hidden />
                <span>
                  {t("ratingsNote", { count: m.analysed })}
                </span>
              </div>
            </>
          )}
          <div className="members" aria-label={t("members", { name: solution.name })}>
            {chips.length ? (
              chips.map((p) => (
                <span key={p.key} className="mchip" title={`${p.name} · ${t(`member.${status(p)}`)}`}>
                  <i className={`dot ${status(p)}`} aria-hidden />
                  {p.name}
                  <FavMark projectKey={p.key} />
                </span>
              ))
            ) : (
              <span className="text-xs text-faint">{t("noProjects")}</span>
            )}
          </div>
        </Link>
        <FavButton kind="solutions" id={solution.id} name={solution.name} />
        {m.trend && (
          <div className="pcard-trend">
            <div className="label">{t("trend")}</div>
            <TrendChart points={m.trend} format="int" label={t("trendLabel", { name: solution.name })} better="lower" />
          </div>
        )}
        <div className="pcard-ft">
          {solution.folder ? (
            <FolderFoot folder={solution.folder} />
          ) : (
            <span>
              <Folders aria-hidden />
              {t("manual")}
            </span>
          )}
          <SolutionStaleChip members={members} />
          <span className="shrink-0 whitespace-nowrap" title={m.latest ?? undefined}>
            <Clock aria-hidden />
            {m.latest ? fAgo(m.latest, tf) : t("never")}
          </span>
        </div>
      </div>
    </div>
  );
}
