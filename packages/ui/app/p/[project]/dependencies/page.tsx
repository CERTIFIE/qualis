import type { Metadata } from "next";
import { PageWidth } from "@/components/shared/PageWidth";
import { EmptyProject } from "@/components/project/EmptyProject";
import { ProjectHeader } from "@/components/project/ProjectHeader";
import { PageQuery } from "@/lib/page-query";
import { ProjectLinks } from "@/lib/project-links";
import { ProjectLoader } from "@/lib/project-loader";
import type { ProjectPageProps } from "@/types/project-page-props";
import { NotChecked } from "./components/NotChecked";
import { SourcesCard } from "./components/SourcesCard";
import { VulnerabilitiesCard } from "./components/VulnerabilitiesCard";
import { CurrentI18n } from "@/lib/i18n/current-i18n";

export async function generateMetadata({ params }: ProjectPageProps): Promise<Metadata> {
  const { t } = await CurrentI18n.read();

  return { title: `${t("page.dependencies")} · ${decodeURIComponent((await params).project)}` };
}

export default async function DependenciesPage({ params, searchParams }: ProjectPageProps) {
  const slug = decodeURIComponent((await params).project);
  const sp = await searchParams;
  const loaded = await ProjectLoader.load(slug, sp);

  if ("empty" in loaded) {
    return <EmptyProject project={loaded.project} />;
  }

  const { project, analysis, report, analysisParam } = loaded;
  const { dependencies } = report;

  return (
    <>
      <ProjectHeader
        project={project}
        analysis={analysis}
        report={report}
        active="dependencies"
        analysisParam={analysisParam}
      />
      <PageWidth>
        {dependencies ? (
          <>
            <SourcesCard dependencies={dependencies} report={report} />
            <VulnerabilitiesCard
              dependencies={dependencies}
              path={PageQuery.value(sp, "path")}
              allHref={ProjectLinks.to(slug, "dependencies", { a: analysisParam })}
            />
          </>
        ) : (
          <NotChecked />
        )}
      </PageWidth>
    </>
  );
}
