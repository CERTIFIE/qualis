import { BranchStaleness, type Staleness } from "@/lib/projects/branch-staleness";
import type { ProjectView } from "@/lib/projects/project-view";
import { UpToDate } from "@/components/projects/UpToDate";
import { StaleBadge } from "@/components/projects/StaleBadge";
import { CurrentI18n } from "@/lib/i18n/current-i18n";

/** Whether the latest analysis of a project is behind its branch, with the name; null when it cannot be known. */
async function stalenessOf({
  name,
  folder,
  analyses: [latest],
}: ProjectView): Promise<{ name: string; s: Staleness } | null> {
  const s = latest ? await BranchStaleness.of(folder, latest.branch, latest.revision) : null;

  return s && { name, s };
}

/** How many projects of a solution have an analysis behind its branch. */
export async function SolutionStaleChip({ members }: { members: ProjectView[] }) {
  const i18n = await CurrentI18n.read();
  const { t } = i18n;
  const known = (await Promise.all(members.map(stalenessOf))).filter((x) => x !== null);
  const stale = known.flatMap(({ name, s }) =>
    s.state === "current" ? [] : [`${name}: ${BranchStaleness.label(s, i18n)}`],
  );

  if (stale.length) {
    return (
      <StaleBadge title={stale.join(" · ")}>
        {t("solution.behind", { stale: stale.length, total: members.length })}
      </StaleBadge>
    );
  }

  return known.length > 0 && known.length === members.length ? <UpToDate /> : null;
}
