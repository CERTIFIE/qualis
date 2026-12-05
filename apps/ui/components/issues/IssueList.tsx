import Link from "next/link";
import type { Issue } from "@qualis/schema";
import { Search } from "@/components/icons";
import { Empty } from "@/components/common/Empty";
import { FileMark } from "@/components/common/FileMark";
import { facetCounts } from "@/lib/derive";
import { fInt } from "@/lib/format";
import type { IssuesView } from "@/lib/issues-view";
import { projectHref } from "@/lib/project";
import { IssueRow } from "./IssueRow";

function groupByFile(page: Issue[]): Array<{ path: string; items: Issue[] }> {
  const groups: Array<{ path: string; items: Issue[] }> = [];

  for (const i of page) {
    const g = groups[groups.length - 1];

    if (g && g.path === i.path) {
      g.items.push(i);
    } else {
      groups.push({ path: i.path, items: [i] });
    }
  }

  return groups;
}

/** The issues shown: grouped by file, or one list when sorted by severity or effort. */
export function IssueList({ view }: { view: IssuesView }) {
  const { all, filtered, page, slug, analysisParam } = view;

  if (!filtered.length) {
    return (
      <div className="card">
        <Empty icon={Search} title={all.length ? "No issues match these filters" : "No issues"}>
          {all.length ? "Remove a filter or clear the search. The count next to each filter shows how many issues remain when you pick it." : "This analysis found no issues."}
        </Empty>
        {all.length > 0 && (
          <div className="pb-5 text-center">
            <Link className="btn" href={projectHref(slug, "issues", { a: analysisParam })}>
              Clear all filters
            </Link>
          </div>
        )}
      </div>
    );
  }

  if (view.sort !== "file") {
    return (
      <div className="card">
        {page.map((i) => (
          <IssueRow key={i.id} issue={i} withPath view={view} />
        ))}
      </div>
    );
  }

  const perFile = facetCounts(filtered, { ...view.filters, file: [] }, "file");

  return groupByFile(page).map((g) => (
    <div key={g.path} className="card igroup">
      <div className="igroup-hd">
        <FileMark path={g.path} />
        <Link href={projectHref(slug, "file", { a: analysisParam, path: g.path, from: "issues" })} title={g.path}>
          {g.path}
        </Link>
        <span className="ml-auto whitespace-nowrap text-xs text-faint">{fInt(perFile.get(g.path) ?? g.items.length)} issues</span>
      </div>
      {g.items.map((i) => (
        <IssueRow key={i.id} issue={i} withPath={false} view={view} />
      ))}
    </div>
  ));
}
