import { CopyButton } from "@/components/common/CopyButton";
import { fAgo } from "@/lib/format";
import { staleness } from "@/lib/staleness";
import type { AnalysisSummary } from "@/lib/store";

/**
 * A thin strip under the header when the analysis shown is behind its branch in the project folder: how many commits,
 * the newest one, and the command that brings the project up to date.
 */
export async function StaleStrip({ folder, analysis }: { folder: string | null; analysis: AnalysisSummary }) {
  const s = await staleness(folder, analysis.branch, analysis.revision);

  if (!s || s.state === "current") {
    return null;
  }

  return (
    <div className="stale-strip" role="status">
      <i className="stale-dot" aria-hidden />
      <span>
        {s.state === "behind" ? (
          <>
            This analysis is{" "}
            <b>
              {s.commits} commit{s.commits === 1 ? "" : "s"} behind {s.branch}
            </b>
          </>
        ) : (
          <>
            <b>{s.branch} has moved</b>: the analysed commit is no longer on it
          </>
        )}{" "}
        · latest commit {fAgo(s.last.date)} (<code>{s.last.revision.slice(0, 7)}</code>)
      </span>
      <CopyButton text={`qualis analyze "${folder}"`} label="Copy qualis analyze" />
    </div>
  );
}
