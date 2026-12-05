import { getTranslations } from "next-intl/server";
import { CopyButton } from "@/components/common/CopyButton";
import { rich } from "@/i18n/rich";
import { fAgo } from "@/lib/format";
import { staleness } from "@/lib/staleness";
import type { AnalysisSummary } from "@/lib/store";

/**
 * A thin strip under the header when the analysis shown is behind its branch in the project folder: how many commits,
 * the newest one, and the command that brings the project up to date.
 */
export async function StaleStrip({ folder, analysis }: { folder: string | null; analysis: AnalysisSummary }) {
  const s = await staleness(folder, analysis.branch, analysis.revision);

  const t = await getTranslations("stale");

  if (!s || s.state === "current") {
    return null;
  }

  return (
    <div className="stale-strip" role="status">
      <i className="stale-dot" aria-hidden />
      <span>
        {s.state === "behind" ? t.rich("stripBehind", { count: s.commits, branch: s.branch, ...rich }) : t.rich("stripMoved", { branch: s.branch, ...rich })}{" "}
        · {t.rich("latestCommit", { ago: fAgo(s.last.date, await getTranslations("format")), revision: s.last.revision.slice(0, 7), ...rich })}
      </span>
      <CopyButton text={`qualis analyze "${folder}"`} label={t("copyCommand")} />
    </div>
  );
}
