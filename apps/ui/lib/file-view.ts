// State of the file page: the file, its issues, the selected issue and rule, duplications, coverage and source.
import type { ActiveRule, DuplicationGroup, DuplicationOccurrence, FileReport, Issue, Report } from "@qualis/schema";
import { lineCoverage } from "@/lib/derive";
import { param, projectHref, type SearchParams } from "@/lib/project";
import type { ProjectView } from "@/lib/store";
import { resolveSource } from "@/lib/source";
import { LANGUAGE } from "@/lib/vocab";

export interface FileView {
  slug: string;
  analysisParam: string | undefined;
  project: ProjectView;
  report: Report;
  file: FileReport;
  path: string;
  fromIssues: boolean;
  /** Issues of the file, in line order. */
  fileIssues: Issue[];
  selected: Issue | undefined;
  /** Position of the selected issue in `fileIssues`, -1 without one. */
  index: number;
  rule: ActiveRule | undefined;
  /** Line to scroll to (0 for none). */
  target: number;
  issueHref: (i: Issue) => string;
  lineHref: (line: number) => string;
  dups: Array<DuplicationOccurrence & { group: DuplicationGroup }>;
  duplicated: (line: number) => boolean;
  dupLines: number;
  cov: number | null;
  segs: string[];
  src: Awaited<ReturnType<typeof resolveSource>>;
  sourceText: string | null;
  hasSource: boolean;
  lang: string;
  /** The most complex functions of the file. */
  functions: FileReport["functions"];
}

export async function fileView(slug: string, sp: SearchParams, loaded: { project: ProjectView; report: Report; analysisParam: string | undefined }, file: FileReport, path: string): Promise<FileView> {
  const { project, report, analysisParam } = loaded;
  const fromIssues = param(sp, "from") === "issues";
  const fileIssues = report.issues.filter((i) => i.path === path).sort((a, b) => a.range.startLine - b.range.startLine || a.range.startColumn - b.range.startColumn);
  const selected = fileIssues.find((i) => i.id === param(sp, "issue"));
  const base = { a: analysisParam, path, ...(fromIssues ? { from: "issues" } : {}) };
  const dups = report.duplications.flatMap((g) => g.occurrences.filter((o) => o.path === path).map((o) => ({ ...o, group: g })));
  const src = await resolveSource(file, project.folder);
  const sourceText = "text" in src ? src.text : null;

  return {
    slug,
    analysisParam,
    project,
    report,
    file,
    path,
    fromIssues,
    fileIssues,
    selected,
    index: selected ? fileIssues.indexOf(selected) : -1,
    rule: selected ? report.rules.find((r) => r.id === selected.ruleId) : undefined,
    target: selected ? selected.range.startLine : Number(param(sp, "line")) || 0,
    issueHref: (i: Issue) => projectHref(slug, "file", { ...base, issue: i.id }),
    lineHref: (line: number) => projectHref(slug, "file", { ...base, line }),
    dups,
    duplicated: (line: number) => dups.some((d) => line >= d.startLine && line <= d.endLine),
    dupLines: file.measures.duplicatedLines,
    cov: lineCoverage(file),
    segs: path.split("/"),
    src,
    sourceText,
    hasSource: sourceText !== null,
    lang: LANGUAGE[file.language]?.name ?? file.language,
    functions: [...file.functions].sort((a, b) => b.complexity - a.complexity).slice(0, 8),
  };
}
