import { FavButton } from "@/components/favorites/FavButton";
import { GitBranch } from "@/lib/icons";
import { TrendChart } from "@/components/charts/TrendChart";
import { IssueTrend } from "@/lib/issue-trend";
import { ProjectLinks } from "@/lib/project-links";
import { GateReasons } from "@/lib/gate-reasons";
import { CardLine } from "../CardLine";
import { CardFoot } from "../CardFoot";
import { CardMain } from "../CardMain";
import { ProjectCardFrame } from "../ProjectCardFrame";
import { CardTrend } from "../CardTrend";
import { ProjectAvatar } from "./components/ProjectAvatar";
import { AnalysedAgo } from "../AnalysedAgo";
import { CardHeading } from "../CardHeading";
import { CardMetrics } from "../CardMetrics";
import { FolderFoot } from "../FolderFoot";
import { GateStamp } from "../GateStamp";
import { InSolution } from "./components/InSolution";
import type { ProjectCardProps } from "./types/project-card-props";
import { StaleChip } from "../StaleChip";
import { UnanalysedCard } from "./components/UnanalysedCard";
import { useI18n } from "#i18n";

/** A project with its latest analysis and the trend of its issues. */
export function ProjectCard({ project, inSolution }: ProjectCardProps) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const [latest] = project.analyses;

  if (!latest) {
    return <UnanalysedCard project={project} inSolution={inSolution} />;
  }

  const trend = IssueTrend.of(project);

  return (
    <ProjectCardFrame>
      <CardMain href={ProjectLinks.to(project.key)}>
        <CardHeading
          avatar={<ProjectAvatar name={project.name} />}
          name={project.name}
          tags={latest.tags}
          status={<GateStamp status={latest.gate} />}
        >
          {project.key}
          {latest.branch && (
            <>
              {" · "}
              <GitBranch aria-hidden />
              {latest.branch}
            </>
          )}
          {` · ${t("count.analyses", { count: project.analyses.length })}`}
        </CardHeading>
        {latest.gate === "failed" && (
          <CardLine isGood={false}>{new GateReasons(i18n).sentence(t("gate.fails"), latest.gateReasons)}</CardLine>
        )}
        <CardMetrics
          metrics={latest}
          ratings={latest.ratings}
          coverageLabel={t("coverage.value", { coverage: format.percent(latest.coverage) })}
        />
      </CardMain>
      {inSolution && (
        <div className="-mt-2 px-5 pb-3">
          <InSolution solution={inSolution} />
        </div>
      )}
      <FavButton kind="projects" id={project.key} name={project.name} />
      {trend.length > 1 && (
        <CardTrend
          label={t(trend.length > 30 ? "projects.trendOfLatest" : "projects.trend", {
            count: Math.min(trend.length, 30),
          })}
        >
          <TrendChart
            inCard
            points={trend}
            format="int"
            label={t("projects.issuesOf", { name: project.name })}
            better="lower"
          />
        </CardTrend>
      )}
      <CardFoot>
        <FolderFoot folder={project.folder} />
        <StaleChip folder={project.folder} analysis={latest} />
        <AnalysedAgo date={latest.finishedAt} />
      </CardFoot>
    </ProjectCardFrame>
  );
}
