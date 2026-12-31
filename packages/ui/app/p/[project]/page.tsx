import type { Metadata } from "next";
import { EmptyProject } from "@/components/project/EmptyProject";
import { ProjectHeader } from "@/components/project/ProjectHeader";
import { Layouts } from "@/lib/layouts/layouts";
import { OverviewView } from "@/lib/overview-view";
import { PageQuery } from "@/lib/page-query";
import { ProjectLoader } from "@/lib/project-loader";
import type { ProjectPageProps } from "@/types/project-page-props";

export async function generateMetadata({ params }: ProjectPageProps): Promise<Metadata> {
  return { title: decodeURIComponent((await params).project) };
}

export default async function OverviewPage({ params, searchParams }: ProjectPageProps) {
  const slug = decodeURIComponent((await params).project);
  const sp = await searchParams;
  const loaded = await ProjectLoader.load(slug, sp);

  if ("empty" in loaded) {
    return <EmptyProject project={loaded.project} />;
  }

  const { project, analysis, report, analysisParam } = loaded;
  const view = new OverviewView(slug, report, ProjectLoader.history(project, analysis), {
    a: analysisParam,
    scope: PageQuery.value(sp, "scope"),
    hs: PageQuery.value(sp, "hs"),
    hm: PageQuery.value(sp, "hm"),
    tab: PageQuery.value(sp, "tab"),
    issue: PageQuery.value(sp, "issue"),
  });

  const { Overview } = await Layouts.current();

  return (
    <>
      <ProjectHeader
        project={project}
        analysis={analysis}
        report={report}
        active="overview"
        analysisParam={analysisParam}
      />
      <Overview view={view} loaded={loaded} />
    </>
  );
}
