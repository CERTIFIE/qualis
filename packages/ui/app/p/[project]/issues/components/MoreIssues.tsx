import Link from "next/link";
import { Looks } from "@/components/shared/lib/looks";
import { IssuesView } from "@/lib/issues-view";
import { Rich } from "@/components/shared/Rich";

/** The button that shows more issues; nothing when all are shown. */
export function MoreIssues({ view }: { view: IssuesView }) {
  const left = view.issues.length - view.limit;

  if (left <= 0) {
    return null;
  }

  return (
    <div className="flex justify-center p-[18px]">
      <Link className={Looks.BUTTON} href={view.self({ n: String(view.limit + IssuesView.PAGE) })} scroll={false}>
        <Rich
          message="issues.more"
          params={{
            count: Math.min(IssuesView.PAGE, left),
            shown: view.limit,
            total: view.issues.length,
          }}
          tags={{ of: (text) => <span className="text-faint">{text}</span> }}
        />
      </Link>
    </div>
  );
}
