import { Clock } from "@/lib/icons";
import { Tile } from "@/components/shared/Tile";
import type { ProjectView } from "@/lib/projects/project-view";
import { useI18n } from "#i18n";

/** The latest analysis of all, as the day and what was analysed. */
export function LatestTile({ project }: { project: ProjectView | undefined }) {
  const { t, format } = useI18n();
  const [latest] = project?.analyses ?? [];

  if (!project || !latest) {
    return <Tile icon={Clock} label={t("projects.latest")} value="—" sub={t("projects.noneYet")} />;
  }

  const sub = [project.name, latest.branch].filter(Boolean).join(" · ");

  return <Tile icon={Clock} label={t("projects.latest")} value={format.day(latest.finishedAt)} sub={sub} />;
}
