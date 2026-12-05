import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Search } from "@/components/icons";
import { CodeLegend } from "@/components/code/CodeLegend";
import { CodeRow } from "@/components/code/CodeRow";
import { CodeTableHead } from "@/components/code/CodeTableHead";
import { CodeTiles } from "@/components/code/CodeTiles";
import { CodeToolbar } from "@/components/code/CodeToolbar";
import { Empty } from "@/components/common/Empty";
import { EmptyProject } from "@/components/EmptyProject";
import { ProjectHeader } from "@/components/ProjectHeader";
import { codeView } from "@/lib/code-view";
import { loadProject, type SearchParams } from "@/lib/project";

type Props = { params: Promise<{ project: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations("pages");

  return { title: t("code", { project: decodeURIComponent((await params).project) }) };
}

export default async function CodePage({ params, searchParams }: Props) {
  const slug = decodeURIComponent((await params).project);
  const sp = await searchParams;
  const loaded = await loadProject(slug, sp);

  if ("empty" in loaded) {
    return <EmptyProject project={loaded.project} />;
  }

  const { project, analysis, report, analysisParam } = loaded;
  const t = await getTranslations("code");
  const view = codeView(slug, sp, report, analysisParam);

  return (
    <>
      <ProjectHeader project={project} analysis={analysis} report={report} active="code" analysisParam={analysisParam} />
      <div className="wrap">
        <CodeTiles view={view} />
        <div className="card mt">
          <CodeToolbar view={view} projectName={project.name} />
          {view.rows.length ? (
            <div className="tbl-wrap">
              <table className="tbl">
                <CodeTableHead view={view} />
                <tbody>
                  {view.rows.map((r) => (
                    <CodeRow key={r.path} row={r} view={view} />
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty icon={Search} title={t("noMatchTitle")}>
              {t("noMatch")}
            </Empty>
          )}
          <CodeLegend />
        </div>
      </div>
    </>
  );
}
