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
                  <span className="sol-tag">Solution</span>
                  {` · ${m.projects} ${m.projects === 1 ? "project" : "projects"}`}
                  {m.analysed < m.projects && ` · ${m.projects - m.analysed} not analysed`}
                  {` · ${fInt(m.analyses)} ${m.analyses === 1 ? "analysis" : "analyses"}`}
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
                Failing:{" "}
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
              <Metrics coverage={m.coverage} issues={m.issues} duplication={m.duplication} ncloc={m.ncloc} ratings={m.ratings} coverageLabel={`Coverage ${m.coverage?.toFixed(1)}%, weighted by lines to cover`} />
              <div className="pcard-note">
                <Info aria-hidden />
                <span>
                  Ratings: worst of {m.analysed} {m.analysed === 1 ? "project" : "projects"} · coverage and duplications weighted by size
                </span>
              </div>
            </>
          )}
          <div className="members" aria-label={`Projects in ${solution.name}`}>
            {chips.length ? (
              chips.map((p) => (
                <span key={p.key} className="mchip" title={`${p.name} · ${status(p) === "nd" ? "no analysis" : status(p) === "fail" ? "quality gate failed" : "quality gate passed"}`}>
                  <i className={`dot ${status(p)}`} aria-hidden />
                  {p.name}
                  <FavMark projectKey={p.key} />
                </span>
              ))
            ) : (
              <span className="text-xs text-faint">No projects yet</span>
            )}
          </div>
        </Link>
        <FavButton kind="solutions" id={solution.id} name={solution.name} />
        {m.trend && (
          <div className="pcard-trend">
            <div className="label">Issues · all projects</div>
            <TrendChart points={m.trend} format="int" label={`${solution.name} issues, all projects`} better="lower" />
          </div>
        )}
        <div className="pcard-ft">
          {solution.folder ? (
            <FolderFoot folder={solution.folder} />
          ) : (
            <span>
              <Folders aria-hidden />
              Manual solution · no folder
            </span>
          )}
          <SolutionStaleChip members={members} />
          <span className="shrink-0 whitespace-nowrap" title={m.latest ?? undefined}>
            <Clock aria-hidden />
            {m.latest ? fAgo(m.latest) : "Never analysed"}
          </span>
        </div>
      </div>
    </div>
  );
}
