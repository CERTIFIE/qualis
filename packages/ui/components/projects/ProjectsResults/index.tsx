import { Card } from "@/components/shared/Card";
import { ProjectsBrowser } from "@/components/favorites/ProjectsBrowser";
import { Note } from "@/components/shared/Note";
import type { Snapshot } from "@/lib/projects/snapshot";
import { ProjectCard } from "../ProjectCard";
import { SolutionCard } from "./components/SolutionCard";
import { useI18n } from "#i18n";

/** The cards of the projects and solutions that match the search; all of them without one. */
export function ProjectsResults({ snapshot, query }: { snapshot: Snapshot; query: string }) {
  const { t } = useI18n();
  const text = query.toLowerCase();
  const projects = snapshot.projects.filter((p) => [p.name, p.key].some((s) => s.toLowerCase().includes(text)));
  // A solution matches by its name or by one of its projects.
  const solutions = snapshot.solutions.filter(
    (s) => s.name.toLowerCase().includes(text) || projects.some((p) => s.projects.includes(p.key)),
  );

  if (!projects.length && !solutions.length) {
    return (
      <Card className="mt-8">
        <Note>{t("projects.noMatch", { query })}</Note>
      </Card>
    );
  }

  return (
    <>
      {text && (
        <div className="mt-6 text-xs text-faint">{t("projects.matching", { count: projects.length, query })}</div>
      )}
      <ProjectsBrowser
        solutions={solutions.map((s) => ({ id: s.id, projects: s.projects, latest: s.latest }))}
        projects={projects.map((p) => ({ key: p.key, latest: p.analyses[0]?.finishedAt ?? null }))}
        solutionCards={Object.fromEntries(
          solutions.map((s) => [s.id, <SolutionCard key={s.id} solution={s} projects={snapshot.projects} />]),
        )}
        projectCards={Object.fromEntries(
          projects.filter((p) => !p.solution).map((p) => [p.key, <ProjectCard key={p.key} project={p} />]),
        )}
        flatCards={Object.fromEntries(
          projects
            .filter((p) => p.solution)
            .map((p) => [p.key, <ProjectCard key={p.key} project={p} inSolution={p.solution} />]),
        )}
      />
    </>
  );
}
