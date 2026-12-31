import type { Aggregate } from "@/types/aggregate";
import type { CodeColumn } from "@/types/code-column";
import { CodeColumns } from "./code-columns";
import { CodeTree } from "./code-tree";
import type { LoadedProject } from "@/types/loaded-project";
import { PageQuery, type SearchParams } from "./page-query";
import { ProjectLinks } from "./project-links";
import type { TreeRow } from "@/types/tree-row";

/** What the code screen shows: a folder of the project as a tree or as a list of files, in an order. */
export class CodeView {
  readonly projectName: string;
  /** The folder shown; empty for the whole project. */
  readonly dir: string;
  readonly mode: "tree" | "files";
  readonly column: CodeColumn;
  /** The column is sorted the other way round. */
  readonly isFlipped: boolean;
  readonly rows: readonly TreeRow[];
  /** The measures of the folder. */
  readonly total: Aggregate;
  private readonly project: string;
  private readonly analysis: string | undefined;
  private readonly text: string | undefined;

  constructor({ project, report, analysisParam }: LoadedProject, query: SearchParams) {
    this.project = project.key;
    this.projectName = project.name;
    this.analysis = analysisParam;
    this.dir = PageQuery.value(query, "dir") ?? "";
    this.text = PageQuery.value(query, "q");
    this.mode = PageQuery.value(query, "view") === "files" ? "files" : "tree";
    this.column = CodeColumns.named(PageQuery.value(query, "sort"), this.mode === "tree" ? "name" : "issues");
    this.isFlipped = PageQuery.value(query, "flip") === "1";

    const files = report.files.filter((f) => !this.dir || f.path.startsWith(`${this.dir}/`));

    this.total = CodeTree.aggregate(files);
    this.rows = this.sorted(this.mode === "tree" ? CodeTree.rows(report.files, this.dir) : this.matching(files));
  }

  get isAscending(): boolean {
    return (this.column.ascendingFirst ?? false) !== this.isFlipped;
  }

  /** The folders from the project to the one shown, each with its path. */
  get folders(): Array<{ name: string; path: string }> {
    const names = this.dir ? this.dir.split("/") : [];

    return names.map((name, i) => ({ name, path: names.slice(0, i + 1).join("/") }));
  }

  /** The name of a row in this view: a file of the list without the folder shown. */
  nameOf(row: TreeRow): string {
    return this.mode === "files" && this.dir ? row.name.slice(this.dir.length + 1) : row.name;
  }

  /** This screen with some parameters changed, in the default order. */
  self(changes: Record<string, string | null>): string {
    const view = this.mode === "files" ? "files" : null;

    return ProjectLinks.to(this.project, "code", {
      a: this.analysis,
      dir: this.dir,
      view,
      q: this.text,
      ...changes,
    });
  }

  /** This screen sorted by a column; the other way round when it already is. */
  sortLink({ sort }: CodeColumn): string {
    return this.self({ sort, flip: sort === this.column.sort && !this.isFlipped ? "1" : null });
  }

  /** The folder of a row in this screen, or the page of its file. */
  rowLink(row: TreeRow): string {
    return row.dir
      ? this.self({ dir: row.path })
      : ProjectLinks.to(this.project, "file", { a: this.analysis, path: row.path });
  }

  /** The files whose path has the text searched, as rows. */
  private matching(files: LoadedProject["report"]["files"]): TreeRow[] {
    const text = (this.text ?? "").toLowerCase();

    return files
      .filter((f) => f.path.toLowerCase().includes(text))
      .map((file) => ({ name: file.path, path: file.path, dir: false, file, agg: CodeTree.aggregate([file]) }));
  }

  /** The rows in the order of the column, folders first. */
  private sorted(rows: TreeRow[]): TreeRow[] {
    const way = this.isAscending ? 1 : -1;

    return rows.sort((a, b) => Number(b.dir) - Number(a.dir) || way * CodeColumns.compare(a, b, this.column));
  }
}
