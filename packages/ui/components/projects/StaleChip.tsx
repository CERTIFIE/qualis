import type { AnalysisSummary } from "@/lib/projects/analysis-summary";
import { BranchStaleness } from "@/lib/projects/branch-staleness";
import { UpToDate } from "./UpToDate";
import { StaleBadge } from "./StaleBadge";
import { CurrentI18n } from "@/lib/i18n/current-i18n";

/** Whether a project's latest analysis is behind its branch (git, in the project folder); nothing when unknown. */
export async function StaleChip({ folder, analysis }: { folder: string; analysis: AnalysisSummary }) {
  const i18n = await CurrentI18n.read();
  const s = await BranchStaleness.of(folder, analysis.branch, analysis.revision);

  if (!s) {
    return null;
  }

  if (s.state === "current") {
    return <UpToDate />;
  }

  return (
    <StaleBadge title={BranchStaleness.title(s, analysis.revision, i18n)}>{BranchStaleness.label(s, i18n)}</StaleBadge>
  );
}
