import { TrendChart } from "@/components/charts/TrendChart";
import { FavButton } from "@/components/favorites/FavButton";
import { AnalysedAgo } from "@/components/projects/AnalysedAgo";
import { CardLine } from "@/components/projects/CardLine";
import { CardFoot } from "@/components/projects/CardFoot";
import { CardHeading } from "@/components/projects/CardHeading";
import { CardMain } from "@/components/projects/CardMain";
import { CardMetrics } from "@/components/projects/CardMetrics";
import { CardTrend } from "@/components/projects/CardTrend";
import { FolderFoot } from "@/components/projects/FolderFoot";
import { GateStamp } from "@/components/projects/GateStamp";
import { ProjectCardFrame } from "@/components/projects/ProjectCardFrame";
import { Looks } from "@/components/shared/lib/looks";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { GateReasons } from "@/lib/gate-reasons";
import { ProjectLinks } from "@/lib/project-links";
import type { ProjectView } from "@/lib/projects/project-view";
import type { GateSummary } from "@/types/gate-summary";
import type { SolutionPanelProps } from "./types/solution-panel-props";
import { FolderLooks } from "../../lib/folder-looks";
import { CardNote } from "../CardNote";
import { NoTrend } from "../NoTrend";
import { SolutionAvatar } from "../SolutionAvatar";
import { SolutionStaleChip } from "../SolutionStaleChip";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";
import type { I18n } from "@/lib/i18n/i18n";

/** With more projects that fail, the card only counts them: its tabs name them all, those that fail first. */
const MOST_NAMES = 3;

/** The outcome of the gates in words: how many projects fail, which ones when they are few, and why. */
function outcomeOf({ status, analysed, failed }: GateSummary, members: ProjectView[], i18n: I18n) {
  const { t } = i18n;

  if (status === "failed") {
    return (
      <CardLine isGood={false}>
        {failed.length <= MOST_NAMES ? (
          <Rich
            message="solution.failingAre"
            params={{ failed: failed.length, total: analysed, names: failed.map((p) => p.name).join(", ") }}
            tags={{ b: (text) => <b className="font-medium">{text}</b> }}
          />
        ) : (
          t("solution.failing", { failed: failed.length, total: analysed })
        )}
        <span className="sr-only">. </span>
        <span className="block">
          {new GateReasons(i18n).across(
            members.flatMap(({ analyses: [latest] }) => (latest?.gate === "failed" ? [latest.gateReasons] : [])),
          )}
        </span>
      </CardLine>
    );
  }

  return (
    <CardLine isGood>{analysed === 1 ? t("solution.onlyPasses") : t("solution.allPass", { count: analysed })}</CardLine>
  );
}

/** The whole solution: the measures of its projects put together. */
export function SolutionPanel({ solution, members, metrics: m }: SolutionPanelProps) {
  const i18n = useI18n();
  const { t, format } = i18n;

  return (
    <ProjectCardFrame isStill className={FolderLooks.CARD}>
      <CardMain href={ProjectLinks.toSolution(solution.id)}>
        <CardHeading
          avatar={<SolutionAvatar />}
          name={solution.name}
          tags={m.tags}
          status={
            m.gate.status === "none" ? (
              <StatusBadge status="no-data" label={t("term.noAnalysis")} />
            ) : (
              <GateStamp status={m.gate.status} />
            )
          }
        >
          <span>
            <span className={`${Looks.LABEL} text-[10px] text-accent`}>{t("solution.solution")}</span>
            {` · ${t("count.projects", { count: m.projects })}`}
            {m.analysed < m.projects && ` · ${t("solution.notAnalysed", { count: m.projects - m.analysed })}`}
            {` · ${t("count.analyses", { count: m.analyses })}`}
          </span>
        </CardHeading>
        {m.ratings ? (
          <>
            {outcomeOf(m.gate, members, i18n)}
            <CardMetrics
              metrics={m}
              ratings={m.ratings}
              coverageLabel={t("solution.coverage", { coverage: format.percent(m.coverage) })}
            />
            <CardNote>{t("solution.note", { count: m.analysed })}</CardNote>
          </>
        ) : (
          <p className="px-5 pb-4 text-xs text-faint phone:px-4">
            {members.length ? t("solution.noneAnalysed") : t("solution.noProjects")}
          </p>
        )}
      </CardMain>
      <FavButton kind="solutions" id={solution.id} name={solution.name} />
      {m.ratings && (
        <CardTrend label={t("solution.issuesOfAll")}>
          {m.trend ? (
            <TrendChart
              inCard
              points={m.trend}
              format="int"
              label={t("solution.issuesOf", { name: solution.name })}
              better="lower"
            />
          ) : (
            <NoTrend />
          )}
        </CardTrend>
      )}
      <CardFoot>
        <FolderFoot folder={solution.folder} />
        <SolutionStaleChip members={members} />
        <AnalysedAgo date={m.latest} />
      </CardFoot>
    </ProjectCardFrame>
  );
}
