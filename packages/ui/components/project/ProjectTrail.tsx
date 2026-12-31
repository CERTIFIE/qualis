import Link from "next/link";
import { Trail } from "@/components/shared/Trail";
import { ChevronRight } from "@/lib/icons";
import { ProjectLinks } from "@/lib/project-links";
import type { ProjectView } from "@/lib/projects/project-view";
import { useI18n } from "#i18n";

/** Where the project is: Projects › its solution › its key. */
export function ProjectTrail({ project }: { project: ProjectView }) {
  const { t } = useI18n();

  return (
    <Trail>
      <Link href="/">{t("page.projects")}</Link>
      <ChevronRight aria-hidden className="size-3" />
      {project.solution && (
        <>
          <Link href={ProjectLinks.toSolution(project.solution.id)} className="normal-case tracking-normal">
            {project.solution.name}
          </Link>
          <ChevronRight aria-hidden className="size-3" />
        </>
      )}
      <span className="font-mono no-ligatures normal-case tracking-normal text-fg">{project.key}</span>
    </Trail>
  );
}
