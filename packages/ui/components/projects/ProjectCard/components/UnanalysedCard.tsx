import { FavButton } from "@/components/favorites/FavButton";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ProjectLinks } from "@/lib/project-links";
import { CardFoot } from "@/components/projects/CardFoot";
import { CardMain } from "@/components/projects/CardMain";
import { ProjectCardFrame } from "@/components/projects/ProjectCardFrame";
import { ProjectAvatar } from "./ProjectAvatar";
import { CardHeading } from "@/components/projects/CardHeading";
import { FolderFoot } from "@/components/projects/FolderFoot";
import { InSolution } from "./InSolution";
import { NoAnalysis } from "@/components/projects/NoAnalysis";
import type { ProjectCardProps } from "../types/project-card-props";
import { useI18n } from "#i18n";

/** A project without an analysis that can be read. */
export function UnanalysedCard({ project, inSolution }: ProjectCardProps) {
  const { t } = useI18n();

  return (
    <ProjectCardFrame isGhost>
      <CardMain href={ProjectLinks.to(project.key)}>
        <CardHeading
          avatar={<ProjectAvatar name={project.name} />}
          name={project.name}
          status={<StatusBadge status="no-data" label={t("term.noAnalysis")} />}
        >
          {project.key}
        </CardHeading>
        <NoAnalysis project={project} />
      </CardMain>
      {inSolution && (
        <div className="px-5 pb-3">
          <InSolution solution={inSolution} />
        </div>
      )}
      <FavButton kind="projects" id={project.key} name={project.name} />
      <CardFoot>
        <FolderFoot folder={project.folder} />
        <span className="inline-flex min-w-0 items-center gap-1.5">{t("projects.reread")}</span>
      </CardFoot>
    </ProjectCardFrame>
  );
}
