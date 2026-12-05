import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Package } from "@/components/icons";
import { EmptyProject } from "@/components/EmptyProject";
import { ProjectHeader } from "@/components/ProjectHeader";
import { Empty } from "@/components/common/Empty";
import { SourcesCard } from "@/components/dependencies/SourcesCard";
import { VulnerabilitiesCard } from "@/components/dependencies/VulnerabilitiesCard";
import { rich } from "@/i18n/rich";
import { loadProject, param, projectHref, type SearchParams } from "@/lib/project";

type Props = { params: Promise<{ project: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getTranslations("pages");

  return { title: t("dependencies", { project: decodeURIComponent((await params).project) }) };
}

export default async function DependenciesPage({ params, searchParams }: Props) {
  const slug = decodeURIComponent((await params).project);
  const sp = await searchParams;
  const loaded = await loadProject(slug, sp);

  if ("empty" in loaded) {
    return <EmptyProject project={loaded.project} />;
  }

  const { project, analysis, report, analysisParam } = loaded;
  const t = await getTranslations("dependencies");
  const deps = report.dependencies;
  const onlyPath = param(sp, "path");
  const vulnerabilities = (deps?.vulnerabilities ?? []).filter((v) => !onlyPath || v.locations.some((l) => l.path === onlyPath));
  const problems = (deps?.sources ?? []).filter((s) => s.status === "partial" || s.status === "failed" || s.staleSince).length;
  const notes = report.diagnostics.filter((d) => d.source === "dependencies" && d.level !== "info");

  return (
    <>
      <ProjectHeader project={project} analysis={analysis} report={report} active="dependencies" analysisParam={analysisParam} />
      <div className="wrap">
        {!deps ? (
          <div className="card">
            <Empty icon={Package} title={t("notRunTitle")}>
              {t.rich("notRun", { ...rich, mono: (chunks) => <span className="mono">{chunks}</span> })}
            </Empty>
          </div>
        ) : (
          <>
            <SourcesCard deps={deps} problems={problems} notes={notes} />
            <VulnerabilitiesCard
              open={vulnerabilities.filter((v) => !v.ignored)}
              accepted={vulnerabilities.filter((v) => v.ignored)}
              packages={deps.packages}
              problems={problems}
              onlyPath={onlyPath}
              allHref={projectHref(slug, "dependencies", { a: analysisParam })}
            />
          </>
        )}
      </div>
    </>
  );
}
