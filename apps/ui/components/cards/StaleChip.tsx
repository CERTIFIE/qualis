import { getTranslations } from "next-intl/server";
import { staleLabel, staleness } from "@/lib/staleness";
import { staleTitle } from "@/lib/cards";

/** Whether a project's latest analysis is behind its branch (git, in the project folder); nothing when unknown. */
export async function StaleChip({ folder, branch, revision }: { folder: string | null; branch: string | null; revision: string | null }) {
  const s = await staleness(folder, branch, revision);
  const t = await getTranslations("stale");

  if (!s) {
    return null;
  }

  if (s.state === "current") {
    return <span className="fresh">{t("upToDate")}</span>;
  }

  return (
    <span className="stale" title={staleTitle(s, revision, t, await getTranslations("format"))}>
      <i className="stale-dot" aria-hidden />
      {staleLabel(s, t)}
    </span>
  );
}
