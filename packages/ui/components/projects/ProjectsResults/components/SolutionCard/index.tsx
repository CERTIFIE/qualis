import type { ProjectView } from "@/lib/projects/project-view";
import type { SolutionView } from "@/lib/projects/solution-view";
import { SolutionSummary } from "@/lib/solution-summary";
import { MemberPanel } from "./components/MemberPanel";
import { SolutionPanel } from "./components/SolutionPanel";
import { SolutionTabs } from "./components/SolutionTabs";
import { useI18n } from "#i18n";

const gateOf = (project: ProjectView): "passed" | "failed" | "none" => project.analyses[0]?.gate ?? "none";

/** A solution: all its projects together, and each one on a sheet of its own, the ones that fail first. */
export function SolutionCard({ solution, projects }: { solution: SolutionView; projects: ProjectView[] }) {
  const { t } = useI18n();
  const found = projects.filter((p) => solution.projects.includes(p.key));
  const failing = found.filter((p) => gateOf(p) === "failed");
  const members = [...failing, ...found.filter((p) => gateOf(p) !== "failed")];
  const metrics = SolutionSummary.of(found.map(SolutionSummary.member));

  return (
    <SolutionTabs
      label={t("solution.projectsIn", { name: solution.name })}
      tabs={[
        {
          id: "",
          name: t("solution.solution"),
          panel: <SolutionPanel solution={solution} members={found} metrics={metrics} />,
        },
        ...members.map((project, i) => ({
          id: project.key,
          name: project.name,
          gate: gateOf(project),
          coverage: project.analyses[0]?.coverage ?? null,
          panel: <MemberPanel solution={solution} project={project} place={i + 1} count={members.length} />,
        })),
      ]}
    />
  );
}
