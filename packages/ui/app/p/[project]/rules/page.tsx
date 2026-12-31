import type { Metadata } from "next";
import { Card } from "@/components/shared/Card";
import { PageWidth } from "@/components/shared/PageWidth";
import { EmptyProject } from "@/components/project/EmptyProject";
import { ProjectHeader } from "@/components/project/ProjectHeader";
import { CardHeader } from "@/components/shared/CardHeader";
import { ProjectLoader } from "@/lib/project-loader";
import type { ProjectPageProps } from "@/types/project-page-props";
import { RulesView } from "@/lib/rules-view";
import { RulesBar } from "./components/RulesBar";
import { RulesTable } from "./components/RulesTable";
import { CurrentI18n } from "@/lib/i18n/current-i18n";

export async function generateMetadata({ params }: ProjectPageProps): Promise<Metadata> {
  const { t } = await CurrentI18n.read();

  return { title: `${t("page.rules")} · ${decodeURIComponent((await params).project)}` };
}

export default async function RulesPage({ params, searchParams }: ProjectPageProps) {
  const { t } = await CurrentI18n.read();
  const slug = decodeURIComponent((await params).project);
  const sp = await searchParams;
  const loaded = await ProjectLoader.load(slug, sp);

  if ("empty" in loaded) {
    return <EmptyProject project={loaded.project} />;
  }

  const { project, analysis, report, analysisParam } = loaded;
  const view = new RulesView(loaded, sp);

  return (
    <>
      <ProjectHeader
        project={project}
        analysis={analysis}
        report={report}
        active="rules"
        analysisParam={analysisParam}
      />
      <PageWidth>
        <RulesBar view={view} />
        <Card>
          <CardHeader title={t("rules.active", { count: view.rules.length })} subtitle={t("rules.subtitle")} />
          <RulesTable view={view} />
        </Card>
      </PageWidth>
    </>
  );
}
