import { CardGrid } from "@/components/shared/CardGrid";
import { CircleX, History, Layers } from "@/lib/icons";
import { Tile } from "@/components/shared/Tile";
import type { Snapshot } from "@/lib/projects/snapshot";
import { Trend } from "@/lib/trend";
import { LatestTile } from "./components/LatestTile";
import { useI18n } from "#i18n";

/** The totals of the Projects page. */
export function ProjectsTiles({ projects, solutions }: Snapshot) {
  const { t, format } = useI18n();
  const failing = projects.filter((p) => p.analyses[0]?.gate === "failed");
  const dates = projects.flatMap((p) => p.analyses.map((a) => a.finishedAt));

  return (
    <CardGrid columns="4">
      <Tile
        icon={Layers}
        label={t("page.projects")}
        value={format.integer(projects.length)}
        sub={t("count.solutions", { count: solutions.length })}
      />
      <Tile
        icon={CircleX}
        label={t("projects.failing")}
        value={format.integer(failing.length)}
        sub={failing.map((p) => p.name).join(", ") || t("projects.noneFailing")}
      />
      <Tile
        icon={History}
        label={t("projects.analyses")}
        value={format.integer(dates.length)}
        sub={t("projects.reportsAndHistory")}
        // One point per analysis (running total), so analyses of the same day are not merged into one.
        trend={Trend.analysesOverTime(dates)}
        trendFormat="count"
      />
      <LatestTile project={projects[0]} />
    </CardGrid>
  );
}
