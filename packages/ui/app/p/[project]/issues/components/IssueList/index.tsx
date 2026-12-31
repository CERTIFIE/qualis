import Link from "next/link";
import { Card } from "@/components/shared/Card";
import { FileMark } from "@/components/shared/FileMark";
import type { IssuesView } from "@/lib/issues-view";
import { IssueRow } from "./components/IssueRow";
import { NoIssues } from "./components/NoIssues";
import { useI18n } from "#i18n";

/** The issues shown: a card per file, or one card in another order. */
export function IssueList({ view, isBeside }: { view: IssuesView; isBeside?: boolean }) {
  const { t } = useI18n();

  if (!view.issues.length) {
    return <NoIssues view={view} />;
  }

  if (view.sort !== "file") {
    return (
      <Card>
        {view.issues.slice(0, view.limit).map((issue) => (
          <IssueRow key={issue.id} view={view} issue={issue} isBeside={isBeside} withPath />
        ))}
      </Card>
    );
  }

  return view.byFile.map(({ path, issues, total }, index) => (
    <Card key={path} {...(index > 0 && { className: "mt-3.5" })}>
      <div
        data-slot="issue-file"
        className="flex items-center gap-2.5 border-b border-line bg-soft px-4 py-[9px] text-[13px]"
      >
        <FileMark path={path} />
        <Link
          href={view.fileLink(path)}
          className="min-w-0 truncate font-mono text-[12px] hover:underline"
          title={path}
        >
          {path}
        </Link>
        <span className="ml-auto whitespace-nowrap text-xs text-faint">{t("count.issues", { count: total })}</span>
      </div>
      {issues.map((issue) => (
        <IssueRow key={issue.id} view={view} issue={issue} isBeside={isBeside} />
      ))}
    </Card>
  ));
}
