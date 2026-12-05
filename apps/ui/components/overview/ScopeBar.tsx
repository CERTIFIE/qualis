import Link from "next/link";
import { fInt } from "@/lib/format";
import { type OverviewCardProps } from "./model";

/** Scope switch (new or overall code) and what new code means in this analysis. */
export function ScopeBar({ report, isNew, links }: OverviewCardProps) {
  const o = report.measures.overall;
  const nc = report.measures.newCode;

  return (
    <div className="mb-[18px] flex flex-wrap items-center justify-between gap-3">
      <div className="seg" role="group" aria-label="Scope">
        <Link href={links.self({ scope: "new" })} aria-current={isNew ? "true" : undefined}>
          New code{nc && <span className="count">{fInt(nc.issues.total)}</span>}
        </Link>
        <Link href={links.self({ scope: "overall" })} aria-current={!isNew ? "true" : undefined}>
          Overall code<span className="count">{fInt(o.issues.total)}</span>
        </Link>
      </div>
      <div className="text-[12.5px] text-faint">
        {report.analysis.newCode && nc ? (
          <>
            {fInt(nc.lines)} lines changed since <code className="mono">{report.analysis.newCode.reference}</code> · merge base{" "}
            <code className="mono">{report.analysis.newCode.baseRevision.slice(0, 7)}</code>
          </>
        ) : report.analysis.newCodeStatus ? (
          `No new code: ${report.analysis.newCodeStatus.message}.`
        ) : (
          "No new-code reference: this analysis ran without one (for example on the default branch)."
        )}
      </div>
    </div>
  );
}
