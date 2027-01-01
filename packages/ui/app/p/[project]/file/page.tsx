import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageWidth } from "@/components/shared/PageWidth";
import { EmptyProject } from "@/components/project/EmptyProject";
import { ProjectHeader } from "@/components/project/ProjectHeader";
import { FileView } from "@/lib/file-view";
import type { LoadedProject } from "@/types/loaded-project";
import { PageQuery } from "@/lib/page-query";
import { ProjectLinks } from "@/lib/project-links";
import { ProjectLoader } from "@/lib/project-loader";
import type { ProjectPageProps } from "@/types/project-page-props";
import { SourceReader, type SourceResult } from "@/lib/projects/source-reader";
import { FileHeading } from "./components/FileHeading";
import { FileMeasures } from "./components/FileMeasures";
import { FilePanel } from "./components/FilePanel";
import { IssuePanel } from "./components/IssuePanel";
import { ScrollToLine } from "./components/ScrollToLine";
import { SourceCard } from "./components/SourceCard";
import { CurrentI18n } from "@/lib/i18n/current-i18n";

export async function generateMetadata({ searchParams }: ProjectPageProps): Promise<Metadata> {
  const { t } = await CurrentI18n.read();
  const path = PageQuery.value(await searchParams, "path") ?? t("file.file");

  return { title: path.split("/").pop() };
}

/**
 * The file of the address; null when it is not analysed code and has issues all the same, as a file with a secret has.
 * The page is not found, or is another one, when the report does not know it.
 */
function requestedFile({ project, report, analysisParam }: LoadedProject, path: string | undefined) {
  const file = report.files.find((f) => f.path === path);

  if (file) {
    return file;
  }

  // Vulnerable dependencies are issues on lockfiles and project files, which are not analysed source files.
  if (path && report.dependencies?.vulnerabilities.some((v) => v.locations.some((l) => l.path === path))) {
    redirect(ProjectLinks.to(project.key, "dependencies", { a: analysisParam, path }));
  }

  if (path && report.issues.some((i) => i.path === path)) {
    return null;
  }

  notFound();
}

export default async function FilePage({ params, searchParams }: ProjectPageProps) {
  const slug = decodeURIComponent((await params).project);
  const sp = await searchParams;
  const loaded = await ProjectLoader.load(slug, sp);

  if ("empty" in loaded) {
    return <EmptyProject project={loaded.project} />;
  }

  const { project, analysis, report, analysisParam } = loaded;
  const path = PageQuery.value(sp, "path");
  const file = requestedFile(loaded, path);
  const view = new FileView(loaded, file ?? FileView.notAnalysed(path ?? ""), sp);
  // The content of a file that is not analysed stays where it is: it may be a secret.
  const source: SourceResult = file ? await SourceReader.read(file, project.folder) : { mode: "not-analysed" };
  const panel = file && <FilePanel view={view} source={source} />;

  return (
    <>
      <ProjectHeader
        project={project}
        analysis={analysis}
        report={report}
        active={view.fromIssues ? "issues" : "code"}
        analysisParam={analysisParam}
      />
      <PageWidth>
        <FileHeading view={view} />
        {file && <FileMeasures file={file} />}
        <div className="mt-3.5 grid grid-cols-[minmax(0,1fr)_380px] items-start gap-6 laptop:grid-cols-1">
          <SourceCard view={view} source={source} />
          {view.selected ? <IssuePanel view={view} issue={view.selected} /> : panel}
        </div>
        {view.target > 0 && "text" in source && <ScrollToLine line={view.target} />}
      </PageWidth>
    </>
  );
}
