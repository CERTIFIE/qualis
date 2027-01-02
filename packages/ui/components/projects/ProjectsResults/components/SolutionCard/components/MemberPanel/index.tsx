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
import { NoAnalysis } from "@/components/projects/NoAnalysis";
import { ProjectCardFrame } from "@/components/projects/ProjectCardFrame";
import { StaleChip } from "@/components/projects/StaleChip";
import { Looks } from "@/components/shared/lib/looks";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { GateReasons } from "@/lib/gate-reasons";
import { IssueTrend } from "@/lib/issue-trend";
import { ProjectLinks } from "@/lib/project-links";
import type { MemberPanelProps } from "./types/member-panel-props";
import { FolderLooks } from "../../lib/folder-looks";
import { CardNote } from "../CardNote";
import { NoTrend } from "../NoTrend";
import { SolutionAvatar } from "../SolutionAvatar";
import { useI18n } from "#i18n";

/** One project, always under the name of its solution. */
export function MemberPanel({ solution, project, place, count }: MemberPanelProps) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const [latest] = project.analyses;
  const trend = IssueTrend.of(project);

  return (
    <ProjectCardFrame isStill className={FolderLooks.CARD}>
      <CardMain href={ProjectLinks.to(project.key)}>
        <CardHeading
          avatar={<SolutionAvatar project={project.name} />}
          name={
            <>
              <span className="font-normal text-faint">{solution.name} / </span>
              {project.name}
            </>
          }
          tags={latest?.tags}
          status={
            latest ? <GateStamp status={latest.gate} /> : <StatusBadge status="no-data" label={t("term.noAnalysis")} />
          }
        >
          <span>
            <span className={`${Looks.LABEL} text-[10px] text-accent`}>
              {t("solution.place", { place, total: count })}
            </span>
            {latest?.branch && ` · ${latest.branch}`}
            {latest && ` · ${t("count.analyses", { count: project.analyses.length })}`}
          </span>
        </CardHeading>
        {latest ? (
          <>
            <CardLine isGood={latest.gate === "passed"}>
              {latest.gate === "passed"
                ? t("gate.itsPasses")
                : new GateReasons(i18n).sentence(t("gate.itsFails"), latest.gateReasons)}
            </CardLine>
            <CardMetrics
              metrics={latest}
              ratings={latest.ratings}
              coverageLabel={t("coverage.value", { coverage: format.percent(latest.coverage) })}
            />
            <CardNote>{t("solution.onlyProject", { name: project.name })}</CardNote>
          </>
        ) : (
          <NoAnalysis project={project} />
        )}
      </CardMain>
      <FavButton kind="projects" id={project.key} name={project.name} />
      {latest && (
        <CardTrend label={t("projects.issuesOfThis")}>
          {trend.length > 1 ? (
            <TrendChart
              inCard
              points={trend}
              format="int"
              label={t("projects.issuesOf", { name: project.name })}
              better="lower"
            />
          ) : (
            <NoTrend />
          )}
        </CardTrend>
      )}
      <CardFoot>
        <FolderFoot folder={project.folder} />
        {latest && <StaleChip folder={project.folder} analysis={latest} />}
        <AnalysedAgo date={latest?.finishedAt ?? null} />
      </CardFoot>
    </ProjectCardFrame>
  );
}
