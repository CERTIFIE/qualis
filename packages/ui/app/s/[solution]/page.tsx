import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Layouts } from "@/lib/layouts/layouts";
import { SolutionSummary } from "@/lib/solution-summary";
import { Workspace } from "@/lib/workspace";
import type { SolutionPageProps } from "@/types/solution-page-props";
import { CurrentI18n } from "@/lib/i18n/current-i18n";

export async function generateMetadata({ params }: SolutionPageProps): Promise<Metadata> {
  const { t } = await CurrentI18n.read();
  const solution = await Workspace.store().solution(decodeURIComponent((await params).solution));

  return { title: solution?.name ?? t("solution.solution") };
}

export default async function SolutionPage({ params }: SolutionPageProps) {
  const id = decodeURIComponent((await params).solution);
  const snapshot = await Workspace.store().scan();
  const solution = snapshot.solutions.find((s) => s.id === id);

  if (!solution) {
    notFound();
  }

  const projects = snapshot.projects.filter((p) => solution.projects.includes(p.key));
  const metrics = SolutionSummary.of(projects.map(SolutionSummary.member));
  const { Solution } = await Layouts.current();

  return <Solution solution={solution} projects={projects} metrics={metrics} />;
}
