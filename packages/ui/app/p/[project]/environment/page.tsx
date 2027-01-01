import type { Metadata } from "next";
import { PageWidth } from "@/components/shared/PageWidth";
import { EmptyProject } from "@/components/project/EmptyProject";
import { ProjectHeader } from "@/components/project/ProjectHeader";
import { ProjectLoader } from "@/lib/project-loader";
import type { ProjectPageProps } from "@/types/project-page-props";
import { NotSearched } from "./components/NotSearched";
import { UnnamedReadsCard } from "./components/UnnamedReadsCard";
import { VariablesCard } from "./components/VariablesCard";
import { CurrentI18n } from "@/lib/i18n/current-i18n";

export async function generateMetadata({ params }: ProjectPageProps): Promise<Metadata> {
  const { t } = await CurrentI18n.read();

  return { title: `${t("page.environment")} · ${decodeURIComponent((await params).project)}` };
}

export default async function EnvironmentPage({ params, searchParams }: ProjectPageProps) {
  const slug = decodeURIComponent((await params).project);
  const loaded = await ProjectLoader.load(slug, await searchParams);

  if ("empty" in loaded) {
    return <EmptyProject project={loaded.project} />;
  }

  const { project, analysis, report, analysisParam } = loaded;
  const { environment } = report;

  return (
    <>
      <ProjectHeader
        project={project}
        analysis={analysis}
        report={report}
        active="environment"
        analysisParam={analysisParam}
      />
      <PageWidth>
        {environment ? (
          <>
            <VariablesCard variables={environment.variables} loaded={loaded} />
            {environment.unnamedReads.length > 0 && (
              <UnnamedReadsCard reads={environment.unnamedReads} loaded={loaded} />
            )}
          </>
        ) : (
          <NotSearched />
        )}
      </PageWidth>
    </>
  );
}
