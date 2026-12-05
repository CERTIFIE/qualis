import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft } from "@/components/icons";
import { ScrollToLine } from "@/components/common/ScrollToLine";
import { EmptyProject } from "@/components/EmptyProject";
import { ProjectHeader } from "@/components/ProjectHeader";
import { FileMark } from "@/components/common/FileMark";
import { loadProject, param, projectHref, type SearchParams } from "@/lib/project";
import { FileCrumbs } from "@/components/file/FileCrumbs";
import { FileDetailsPanel } from "@/components/file/FileDetailsPanel";
import { FileMeasures } from "@/components/file/FileMeasures";
import { IssuePanel } from "@/components/file/IssuePanel";
import { NoSourceCard } from "@/components/file/NoSourceCard";
import { SourceCard } from "@/components/file/SourceCard";
import { fileView } from "@/lib/file-view";

type Props = { params: Promise<{ project: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const t = await getTranslations("file");
  const path = param(await searchParams, "path") ?? t("title");

  return { title: path.split("/").pop() };
}

export default async function FilePage({ params, searchParams }: Props) {
  const slug = decodeURIComponent((await params).project);
  const sp = await searchParams;
  const loaded = await loadProject(slug, sp);

  if ("empty" in loaded) {
    return <EmptyProject project={loaded.project} />;
  }

  const { project, analysis, report, analysisParam } = loaded;
  const path = param(sp, "path");
  const file = report.files.find((f) => f.path === path);

  // Vulnerable dependencies are issues on lockfiles and project files, which are not analysed source files.
  if (path && !file && report.dependencies?.vulnerabilities.some((v) => v.locations.some((l) => l.path === path))) {
    redirect(projectHref(slug, "dependencies", { a: analysisParam, path }));
  }

  if (!path || !file) {
    notFound();
  }

  const t = await getTranslations("file");
  const view = await fileView(slug, sp, loaded, file, path);
  const { fromIssues, segs, target, hasSource } = view;

  return (
    <>
      <ProjectHeader project={project} analysis={analysis} report={report} active={fromIssues ? "issues" : "code"} analysisParam={analysisParam} />
      <div className="wrap">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <FileCrumbs view={view} />
            <div className="file-title">
              <FileMark path={path} />
              <h2>{segs[segs.length - 1]}</h2>
              {(file.newLines?.length ?? 0) > 0 && <span className="badge b-new">{t("changed")}</span>}
            </div>
          </div>
          <Link className="btn sm" href={fromIssues ? projectHref(slug, "issues", { a: analysisParam }) : projectHref(slug, "code", { a: analysisParam, dir: segs.slice(0, -1).join("/") })}>
            <ChevronLeft aria-hidden />
            {fromIssues ? t("backToIssues") : t("backToCode")}
          </Link>
        </div>
        <FileMeasures view={view} />
        <div className="file-layout mt">
          {hasSource ? <SourceCard view={view} /> : <NoSourceCard view={view} />}
          {view.selected ? <IssuePanel view={view} /> : <FileDetailsPanel view={view} />}
        </div>
        {target > 0 && hasSource && <ScrollToLine line={target} />}
      </div>
    </>
  );
}
