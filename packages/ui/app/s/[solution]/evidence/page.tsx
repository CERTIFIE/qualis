import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EvidenceViews } from "@/components/evidence/EvidenceViews";
import { CurrentI18n } from "@/lib/i18n/current-i18n";
import { ProjectStore } from "@/lib/projects/project-store";
import { SolutionSummary } from "@/lib/solution-summary";
import { Workspace } from "@/lib/workspace";
import type { SolutionPageProps } from "@/types/solution-page-props";
import { SolutionHeader } from "../components/SolutionHeader";

export async function generateMetadata({ params }: SolutionPageProps): Promise<Metadata> {
  const { t } = await CurrentI18n.read();
  const solution = await Workspace.store().solution(decodeURIComponent((await params).solution));

  return { title: `${t("page.evidence")} · ${solution?.name ?? t("solution.solution")}` };
}

/** The compliance evidence of every project of a solution, on one line of time. */
export default async function SolutionEvidencePage({ params }: SolutionPageProps) {
  const id = decodeURIComponent((await params).solution);
  const store = Workspace.store();
  const { solutions, projects } = await store.scan();
  const solution = solutions.find((s) => s.id === id);

  if (!solution) {
    notFound();
  }

  const members = projects.filter((p) => solution.projects.includes(p.key));
  const evidence = await store.evidence(ProjectStore.evidenceProjects(solution, projects));

  return (
    <>
      <SolutionHeader
        solution={solution}
        metrics={SolutionSummary.of(members.map(SolutionSummary.member))}
        active="evidence"
      />
      <EvidenceViews evidence={evidence} unreadable={solution.evidence - evidence.length} />
    </>
  );
}
