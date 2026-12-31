import type { Metadata } from "next";
import { EmptyProject } from "@/components/project/EmptyProject";
import { ProjectHeader } from "@/components/project/ProjectHeader";
import { IssuesView } from "@/lib/issues-view";
import { Layouts } from "@/lib/layouts/layouts";
import { ProjectLoader } from "@/lib/project-loader";
import type { ProjectPageProps } from "@/types/project-page-props";
import { CurrentI18n } from "@/lib/i18n/current-i18n";

export async function generateMetadata({ params }: ProjectPageProps): Promise<Metadata> {
  const { t } = await CurrentI18n.read();

  return { title: `${t("page.issues")} · ${decodeURIComponent((await params).project)}` };
}

export default async function IssuesPage({ params, searchParams }: ProjectPageProps) {
  const slug = decodeURIComponent((await params).project);
  const sp = await searchParams;
  const loaded = await ProjectLoader.load(slug, sp);

  if ("empty" in loaded) {
    return <EmptyProject project={loaded.project} />;
  }

  const { project, analysis, report, analysisParam } = loaded;
  const view = new IssuesView(loaded, sp);
  const { Issues } = await Layouts.current();

  return (
    <>
      <ProjectHeader
        project={project}
        analysis={analysis}
        report={report}
        active="issues"
        analysisParam={analysisParam}
      />
      <Issues view={view} loaded={loaded} />
    </>
  );
}
