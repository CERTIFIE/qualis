import { getTranslations } from "next-intl/server";
import { staleLabel, staleness, type Staleness } from "@/lib/staleness";
import { type ProjectView } from "@/lib/store";

/** How many projects of a solution have an analysis behind its branch. */
export async function SolutionStaleChip({ members }: { members: ProjectView[] }) {
  const known = (
    await Promise.all(members.map(async (p) => ({ p, s: p.analyses[0] ? await staleness(p.folder, p.analyses[0].branch, p.analyses[0].revision) : null })))
  ).filter((x): x is { p: ProjectView; s: Staleness } => x.s !== null);

  const t = await getTranslations("stale");

  if (!known.length) {
    return null;
  }

  const stale = known.filter((x): x is { p: ProjectView; s: Exclude<Staleness, { state: "current" }> } => x.s.state !== "current");

  if (!stale.length) {
    return known.length === members.length ? <span className="fresh">{t("upToDate")}</span> : null;
  }

  return (
    <span className="stale" title={stale.map((x) => `${x.p.name}: ${staleLabel(x.s, t)}`).join(" · ")}>
      <i className="stale-dot" aria-hidden />
      {t("membersBehind", { stale: stale.length, total: members.length })}
    </span>
  );
}
