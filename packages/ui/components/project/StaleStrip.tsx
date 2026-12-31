import { StaleDot } from "@/components/shared/StaleDot";
import { CopyButton } from "@/components/shared/CopyButton";
import type { AnalysisSummary } from "@/lib/projects/analysis-summary";
import { BranchStaleness } from "@/lib/projects/branch-staleness";
import { CurrentI18n } from "@/lib/i18n/current-i18n";
import { Rich } from "@/components/shared/Rich";

/**
 * A thin strip under the header when the analysis shown is behind its branch in the project folder: how many commits,
 * the newest one, and the command that brings the project up to date.
 */
export async function StaleStrip({ folder, analysis }: { folder: string; analysis: AnalysisSummary }) {
  const { t, format } = await CurrentI18n.read();
  const s = await BranchStaleness.of(folder, analysis.branch, analysis.revision);

  if (!s || s.state === "current") {
    return null;
  }

  return (
    <output className="mt-3.5 flex animate-strip-in items-center gap-2.5 rounded-card border-[0.5px] border-warning/30 bg-warning-soft py-[7px] pr-2 pl-3 text-[13px] text-warning-strong motion-reduce:animate-none phone:flex-wrap">
      <StaleDot />
      <span>
        <Rich
          message={s.state === "behind" ? "stale.behind" : "stale.moved"}
          params={{
            ...(s.state === "behind" && { count: s.commits }),
            branch: s.branch,
            ago: format.ago(s.last.date),
            revision: s.last.revision.slice(0, 7),
          }}
          tags={{
            b: (text) => <b className="font-medium">{text}</b>,
            code: (text) => (
              <code className="rounded-sm border-[0.5px] border-warning/30 bg-bg/60 px-[5px] text-[12px]">{text}</code>
            ),
          }}
        />
      </span>
      <CopyButton
        text={`qualis analyze "${folder}"`}
        label={t("stale.copy")}
        className="ml-auto inline-flex flex-none cursor-pointer items-center gap-[5px] rounded-full border-[0.5px] border-warning/40 bg-bg px-2.5 py-1 font-mono text-[10.5px] tracking-[0.06em] whitespace-nowrap text-warning uppercase transition-[background-color] hover:bg-warning-soft [&_svg]:size-3"
      />
    </output>
  );
}
