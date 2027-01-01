import type { ActiveRule, DuplicationGroup, DuplicationOccurrence, FileReport, Issue, Report } from "@qualis/schema";
import type { LoadedProject } from "@/types/loaded-project";
import { PageQuery, type SearchParams } from "./page-query";
import { ProjectLinks } from "./project-links";

/** What the page of a file shows: its issues, the one selected, its duplications, and the links that leave it. */
export class FileView {
  readonly report: Report;
  readonly file: FileReport;
  /** In the order of the code. */
  readonly issues: readonly Issue[];
  readonly selected: Issue | undefined;
  /** The line the page opens on: of the selected issue, or the one asked for; 0 for none. */
  readonly target: number;
  /** The page was opened from the list of issues, and goes back to it. */
  readonly fromIssues: boolean;
  /** The blocks of this file that are repeated somewhere, with the group of each. */
  readonly duplications: ReadonlyArray<DuplicationOccurrence & { group: DuplicationGroup }>;
  private readonly project: string;
  private readonly analysis: string | undefined;

  constructor({ project, report, analysisParam }: LoadedProject, file: FileReport, query: SearchParams) {
    this.project = project.key;
    this.analysis = analysisParam;
    this.report = report;
    this.file = file;

    this.issues = report.issues
      .filter((i) => i.path === file.path)
      .sort((a, b) => a.range.startLine - b.range.startLine || a.range.startColumn - b.range.startColumn);

    const issue = PageQuery.value(query, "issue");

    this.selected = this.issues.find((i) => i.id === issue);
    this.target = this.selected?.range.startLine ?? (Number(PageQuery.value(query, "line")) || 0);
    this.fromIssues = PageQuery.value(query, "from") === "issues";

    this.duplications = report.duplications.flatMap((group) =>
      group.occurrences.filter((o) => o.path === file.path).map((o) => ({ ...o, group })),
    );
  }

  /** What is known of a file that has issues and is not analysed code: its path. */
  static notAnalysed(path: string): FileReport {
    return {
      path,
      language: "",
      plugin: "",
      measures: {
        lines: 0,
        ncloc: 0,
        commentLines: 0,
        functions: 0,
        classes: 0,
        statements: 0,
        complexity: 0,
        cognitiveComplexity: 0,
        issues: 0,
        duplicatedLines: 0,
        technicalDebtMinutes: 0,
        halstead: null,
        maintainabilityIndex: null,
      },
      functions: [],
    };
  }

  /** The folders the file is in, outermost first, each with its path. */
  get folders(): Array<{ name: string; path: string }> {
    const names = this.file.path.split("/").slice(0, -1);

    return names.map((name, i) => ({ name, path: names.slice(0, i + 1).join("/") }));
  }

  get name(): string {
    return this.file.path.split("/").at(-1) ?? this.file.path;
  }

  /** Lines of the file are new code. */
  get isChanged(): boolean {
    return (this.file.newLines?.length ?? 0) > 0;
  }

  /** The rule of an issue, when the report describes it. */
  ruleOf(issue: Issue): ActiveRule | undefined {
    return this.report.rules.find((r) => r.id === issue.ruleId);
  }

  /** The page the file was opened from: the issues, or the folder in the code. */
  backLink(): string {
    return this.fromIssues
      ? ProjectLinks.to(this.project, "issues", { a: this.analysis })
      : this.folderLink(this.folders.at(-1)?.path ?? "");
  }

  folderLink(dir: string): string {
    return ProjectLinks.to(this.project, "code", { a: this.analysis, dir });
  }

  ruleLink(rule: ActiveRule): string {
    return ProjectLinks.to(this.project, `rules/${encodeURIComponent(rule.id)}`, { a: this.analysis });
  }

  /** This page with an issue selected. */
  issueLink(issue: Issue): string {
    return this.self({ issue: issue.id });
  }

  /** This page on a line. */
  lineLink(line: number): string {
    return this.self({ line });
  }

  /** The page of another place that repeats a block. */
  occurrenceLink({ path, startLine }: DuplicationOccurrence): string {
    return ProjectLinks.to(this.project, "file", { a: this.analysis, path, line: startLine });
  }

  private self(params: { issue: string } | { line: number }): string {
    const from = this.fromIssues ? "issues" : null;

    return ProjectLinks.to(this.project, "file", { a: this.analysis, path: this.file.path, from, ...params });
  }
}
