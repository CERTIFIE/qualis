import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ProjectCard } from "@/components/cards/ProjectCard";
import { Folders } from "@/components/icons";
import { AddProjectsButton } from "@/components/solutions/AddProjectsButton";
import { Empty } from "@/components/common/Empty";
import { Note } from "@/components/common/Note";
import { SolutionGatesCard } from "@/components/solution/SolutionGatesCard";
import { SolutionHeader } from "@/components/solution/SolutionHeader";
import { SolutionRatingsCard } from "@/components/solution/SolutionRatingsCard";
import { SolutionTiles } from "@/components/solution/SolutionTiles";
import { store } from "@/lib/data";
import { aggregateSolution } from "@/lib/solutions";
import { memberOf } from "@/lib/store";

type Props = { params: Promise<{ solution: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const solution = await store().solution(decodeURIComponent((await params).solution));
  const t = await getTranslations("solution");

  return { title: solution?.name ?? t("title") };
}

export default async function SolutionPage({ params }: Props) {
  const id = decodeURIComponent((await params).solution);
  const t = await getTranslations("solution");
  const snapshot = await store().scan();
  const solution = snapshot.solutions.find((x) => x.id === id);

  if (!solution) {
    notFound();
  }

  const projects = snapshot.projects.filter((p) => solution.projects.includes(p.key));
  const m = aggregateSolution(projects.map(memberOf));

  return (
    <>
      <SolutionHeader solution={solution} m={m} />
      <div className="wrap">
        {!projects.length ? (
          <div className="card">
            <Empty icon={Folders} title={t("emptyTitle")}>
              {t("empty")}
            </Empty>
            <div className="flex justify-center px-5 pb-6">
              <AddProjectsButton id={solution.id} name={solution.name} primary />
            </div>
          </div>
        ) : (
          <>
            <SolutionTiles m={m} />
            <div className="cards split-sol mt">
              <SolutionGatesCard projects={projects} m={m} />
              <SolutionRatingsCard m={m} />
            </div>
            <div className="mt">
              <Note>{t("howCombined")}</Note>
            </div>
          </>
        )}
        {projects.length > 0 && (
          <>
            <div className="section-title">
              <h2>{t("projects")}</h2>
              <div className="st-tools">
                <AddProjectsButton id={solution.id} name={solution.name} />
                <span className="eyebrow m-0 hide-sm">{t("sorted")}</span>
              </div>
            </div>
            <div className="pgrid">
              {projects.map((p) => (
                <ProjectCard key={p.key} p={p} />
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}
