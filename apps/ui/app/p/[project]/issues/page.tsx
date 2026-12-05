import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EmptyProject } from "@/components/EmptyProject";
import { IssueFacets } from "@/components/issues/IssueFacets";
import { IssueList } from "@/components/issues/IssueList";
import { IssuesToolbar } from "@/components/issues/IssuesToolbar";
import { FilterChips } from "@/components/issues/FilterChips";
import { ShowMore } from "@/components/issues/ShowMore";
import { TypeTiles } from "@/components/issues/TypeTiles";
import { ProjectHeader } from "@/components/ProjectHeader";
import { issuesView } from "@/lib/issues-view";
import { loadProject, type SearchParams } from "@/lib/project";

type Props = { params: Promise<{ project: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations("pages");

  return { title: t("issues", { project: decodeURIComponent((await params).project) }) };
}

export default async function IssuesPage({ params, searchParams }: Props) {
  const slug = decodeURIComponent((await params).project);
  const sp = await searchParams;
  const loaded = await loadProject(slug, sp);

  if ("empty" in loaded) {
    return <EmptyProject project={loaded.project} />;
  }

  const { project, analysis, report, analysisParam } = loaded;
  const view = issuesView(slug, sp, report, analysisParam, await getTranslations());

  return (
    <>
      <ProjectHeader project={project} analysis={analysis} report={report} active="issues" analysisParam={analysisParam} />
      <div className="wrap">
        <div className="issues-layout">
          <IssueFacets view={view} />

          <div className="min-w-0">
            <TypeTiles view={view} />
            <IssuesToolbar view={view} />
            <FilterChips view={view} />
            <IssueList view={view} />
            <ShowMore view={view} />
          </div>
        </div>
      </div>
    </>
  );
}
