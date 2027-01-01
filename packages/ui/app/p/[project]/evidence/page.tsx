import type { Metadata } from "next";
import { EvidenceViews } from "@/components/evidence/EvidenceViews";
import { EmptyProject } from "@/components/project/EmptyProject";
import { ProjectHeader } from "@/components/project/ProjectHeader";
import { CurrentI18n } from "@/lib/i18n/current-i18n";
import { ProjectLoader } from "@/lib/project-loader";
import { Workspace } from "@/lib/workspace";
import type { ProjectPageProps } from "@/types/project-page-props";

export async function generateMetadata({ params }: ProjectPageProps): Promise<Metadata> {
  const { t } = await CurrentI18n.read();

  return { title: `${t("page.evidence")} · ${decodeURIComponent((await params).project)}` };
}

export default async function EvidencePage({ params, searchParams }: ProjectPageProps) {
  const slug = decodeURIComponent((await params).project);
  const loaded = await ProjectLoader.load(slug, await searchParams);

  if ("empty" in loaded) {
    return <EmptyProject project={loaded.project} />;
  }

  const { project, analysis, report, analysisParam } = loaded;
  const evidence = await Workspace.store().evidence([project]);

  return (
    <>
      <ProjectHeader
        project={project}
        analysis={analysis}
        report={report}
        active="evidence"
        analysisParam={analysisParam}
      />
      <EvidenceViews evidence={evidence} unreadable={project.evidence.length - evidence.length} />
    </>
  );
}
