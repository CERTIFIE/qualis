// State of the code page derived from the search params: folder, view, sort, the rows of the table and their totals.
import type { Report } from "@qualis/schema";
import { aggregate, aggregateCoverage, treeRows, type TreeRow } from "@/lib/derive";
import { param, projectHref, type SearchParams } from "@/lib/project";

/** The columns of the table; their labels are code.columns.<key> in the dictionary. */
export const CODE_COLUMNS = [
  ["name", ""],
  ["ncloc", "num"],
  ["complexity", "num"],
  ["cognitive", "num"],
  ["mi", "num"],
  ["coverage", "num"],
  ["dup", "num"],
  ["issues", "num"],
  ["debt", "num"],
] as const;

export type SortKey = (typeof CODE_COLUMNS)[number][0];

/** Columns where a low value is the interesting one: they sort ascending by default. */
const ASCENDING_FIRST = new Set<SortKey>(["name", "mi", "coverage"]);

export interface CodeView {
  slug: string;
  analysisParam: string | undefined;
  dir: string;
  /** The folder as path segments, for the breadcrumbs. */
  segs: string[];
  view: "tree" | "files";
  sortKey: SortKey;
  flipped: boolean;
  ascending: boolean;
  rows: TreeRow[];
  total: ReturnType<typeof aggregate>;
  /** Same page with other search params. */
  href: (patch: Record<string, string | null>) => string;
  /** The name shown for a row: in the file list, the path below the folder. */
  name: (path: string) => string;
}

function sortValue(r: TreeRow, key: SortKey): number | string {
  switch (key) {
    case "name":
      return r.name.toLowerCase();
    case "ncloc":
      return r.agg.ncloc;
    case "complexity":
      return r.agg.complexity;
    case "cognitive":
      return r.agg.cognitive;
    case "mi":
      return r.agg.minMaintainability ?? 999;
    case "coverage":
      return aggregateCoverage(r.agg) ?? 999;
    case "dup":
      return r.agg.duplicatedLines;
    case "issues":
      return r.agg.issues;
    case "debt":
      return r.agg.debt;
  }
}

export function codeView(slug: string, sp: SearchParams, report: Report, analysisParam: string | undefined): CodeView {
  const dir = param(sp, "dir") ?? "";
  const view = param(sp, "view") === "files" ? "files" : "tree";
  const sortParam = param(sp, "sort") as SortKey | undefined;
  const sortKey: SortKey = sortParam && CODE_COLUMNS.some((c) => c[0] === sortParam) ? sortParam : view === "tree" ? "name" : "issues";
  const flipped = param(sp, "flip") === "1";
  const ascending = ASCENDING_FIRST.has(sortKey) !== flipped;
  const text = (param(sp, "q") ?? "").toLowerCase();
  const inDir = report.files.filter((f) => !dir || f.path.startsWith(`${dir}/`));
  const rows: TreeRow[] =
    view === "tree"
      ? treeRows(report.files, dir)
      : inDir.filter((f) => !text || f.path.toLowerCase().includes(text)).map((f) => ({ name: f.path, path: f.path, dir: false, file: f, agg: aggregate([f]) }));

  rows.sort((a, b) => {
    if (view === "tree" && a.dir !== b.dir) {
      return a.dir ? -1 : 1;
    }

    const x = sortValue(a, sortKey);
    const y = sortValue(b, sortKey);
    const r = typeof x === "string" ? x.localeCompare(y as string) : x - (y as number);

    return ascending ? r : -r;
  });

  const keep = { a: analysisParam, dir: dir || null, view: view === "files" ? "files" : null, q: param(sp, "q") };

  return {
    slug,
    analysisParam,
    dir,
    segs: dir ? dir.split("/") : [],
    view,
    sortKey,
    flipped,
    ascending,
    rows,
    total: aggregate(inDir),
    href: (patch) => projectHref(slug, "code", { ...keep, ...patch }),
    name: view === "files" && dir ? (p: string) => p.slice(dir.length + 1) : (p: string) => p,
  };
}
