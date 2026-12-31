import type { Metadata } from "next";
import { Card } from "@/components/shared/Card";
import { PageWidth } from "@/components/shared/PageWidth";
import { EmptyProject } from "@/components/project/EmptyProject";
import { ProjectHeader } from "@/components/project/ProjectHeader";
import { CodeView } from "@/lib/code-view";
import { ProjectLoader } from "@/lib/project-loader";
import type { ProjectPageProps } from "@/types/project-page-props";
import { CodeHeading } from "./components/CodeHeading";
import { CodeLegend } from "./components/CodeLegend";
import { CodeTable } from "./components/CodeTable";
import { CodeTiles } from "./components/CodeTiles";
import { CurrentI18n } from "@/lib/i18n/current-i18n";

export async function generateMetadata({ params }: ProjectPageProps): Promise<Metadata> {
  const { t } = await CurrentI18n.read();

  return { title: `${t("page.code")} · ${decodeURIComponent((await params).project)}` };
}

export default async function CodePage({ params, searchParams }: ProjectPageProps) {
  const slug = decodeURIComponent((await params).project);
  const sp = await searchParams;
  const loaded = await ProjectLoader.load(slug, sp);

  if ("empty" in loaded) {
    return <EmptyProject project={loaded.project} />;
  }

  const { project, analysis, report, analysisParam } = loaded;
  const view = new CodeView(loaded, sp);

  return (
    <>
      <ProjectHeader
        project={project}
        analysis={analysis}
        report={report}
        active="code"
        analysisParam={analysisParam}
      />
      <PageWidth>
        <CodeTiles view={view} />
        <Card className="mt-3.5">
          <CodeHeading view={view} />
          <CodeTable view={view} />
          <CodeLegend />
        </Card>
      </PageWidth>
    </>
  );
}
