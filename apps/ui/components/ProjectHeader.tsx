import Link from "next/link";
import { Suspense } from "react";
import type { Report } from "@qualis/schema";
import { AnalysisSelect } from "@/components/common/AnalysisSelect";
import { ChevronRight, CircleX, Clock, GitBranch, GitCommit, History, TriangleAlert } from "./icons";
import { FavButton } from "@/components/favorites/FavButton";
import { ProjectMenu } from "./ProjectMenu";
import { GatePill } from "@/components/common/GatePill";
import { fDate, fDay, fInt } from "@/lib/format";
import { projectHref } from "@/lib/project";
import type { AnalysisSummary, ProjectView } from "@/lib/store";
import { SourceChips } from "./SourceChips";
import { StaleStrip } from "./StaleStrip";

export type ProjectTab = "overview" | "issues" | "code" | "rules" | "dependencies";

export function ProjectHeader({
  project,
  analysis,
  report,
  active,
  analysisParam,
}: {
  project: ProjectView;
  analysis?: AnalysisSummary;
  report?: Report;
  active: ProjectTab;
  analysisParam?: string | undefined;
}) {
  const a = report?.analysis;
  const gate = report?.qualityGate;
  const failed = gate?.conditions.filter((c) => c.status === "failed").length ?? 0;
  const ap = { a: analysisParam };
  const tabs: Array<[ProjectTab, string, string, number | null]> = report
    ? [
      ["overview", "Overview", projectHref(project.key, "", ap), null],
      ["issues", "Issues", projectHref(project.key, "issues", ap), report.issues.length],
      ["code", "Code", projectHref(project.key, "code", ap), report.files.length],
      ["rules", "Rules", projectHref(project.key, "rules", ap), report.rules.length],
      ...(report.dependencies
        ? [["dependencies", "Dependencies", projectHref(project.key, "dependencies", ap), report.dependencies.vulnerabilities.filter((v) => !v.ignored).length] as [ProjectTab, string, string, number]]
        : []),
    ]
    : [];

  return (
    <section className="band">
      <div className="wrap">
        <div className="page-hd">
          <div className="eyebrow">
            <Link href="/">Projects</Link>
            <ChevronRight aria-hidden className="size-3" />
            {project.solution && (
              <>
                <Link href={`/s/${encodeURIComponent(project.solution.id)}`} className="normal-case tracking-normal">
                  {project.solution.name}
                </Link>
                <ChevronRight aria-hidden className="size-3" />
              </>
            )}
            <span className="mono normal-case tracking-normal text-fg">{project.key}</span>
          </div>
          <div className="title-row">
            <div className="min-w-0">
              <h1 className="title flex items-center gap-2.5">
                {project.name}
                <FavButton kind="projects" id={project.key} name={project.name} inline />
              </h1>
              <div className="chips">
                <SourceChips project={project} />
                <span className="chip">
                  <History aria-hidden />
                  {fInt(project.analyses.length)} {project.analyses.length === 1 ? "analysis" : "analyses"}
                </span>
                {a?.vcs?.branch && (
                  <span className="chip">
                    <GitBranch aria-hidden />
                    {a.vcs.branch}
                  </span>
                )}
                {a?.vcs?.revision && (
                  <span className="chip" title={a.vcs.revision}>
                    <GitCommit aria-hidden />
                    <code>{a.vcs.revision.slice(0, 7)}</code>
                  </span>
                )}
                {a && (
                  <span className="chip">
                    <Clock aria-hidden />
                    {fDate(a.finishedAt)}
                  </span>
                )}
              </div>
            </div>
            <div className="hd-actions">
              <div className="hd-pair">
                {analysis && project.analyses.length > 1 && (
                  <Suspense>
                    <AnalysisSelect
                      current={analysis.id}
                      options={project.analyses.map((x, i) => ({
                        id: x.id,
                        label: `${fDay(x.finishedAt)}${x.branch ? ` · ${x.branch}` : ""} · ${i === 0 ? "latest" : x.origin === "upload" ? "uploaded" : "history"}`,
                      }))}
                    />
                  </Suspense>
                )}
                <ProjectMenu projectKey={project.key} name={project.name} folder={project.folder} uploads={project.uploadFiles} solution={project.solution} />
              </div>
              <GatePill status={gate?.status ?? null} {...(report ? { href: projectHref(project.key, "", ap) } : {})} />
            </div>
          </div>
          {analysis && <StaleStrip folder={project.folder} analysis={analysis} />}
          {project.folderState === "missing" && (
            <div className="sub flex items-center gap-1.5 text-warning">
              <TriangleAlert aria-hidden className="size-3.5" />
              The folder {project.folder} is not reachable (moved, deleted or not mounted); only uploaded analyses are shown.
            </div>
          )}
          {gate?.status === "failed" && (
            <div className="sub flex items-center gap-1.5 text-danger">
              <CircleX aria-hidden className="size-3.5" />
              {failed} of {gate.conditions.length} conditions failed on <b className="font-medium">{gate.name}</b>
            </div>
          )}
        </div>
        {tabs.length > 0 && (
          <nav className="tabs" aria-label="Project">
            {tabs.map(([key, label, href, count]) => (
              <Link key={key} href={href} aria-current={key === active ? "page" : undefined}>
                {label}
                {count !== null && <span className="count">· {fInt(count)}</span>}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </section>
  );
}
