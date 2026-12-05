// Helpers of the project and solution cards: initials, links and the tooltip of a stale analysis.
import type { ScopedTranslator } from "@/i18n/translator";
import { fAgo } from "@/lib/format";
import { type Staleness } from "@/lib/staleness";

// The cards of the Projects page and of a solution dashboard: one per project, one per solution.

export function initials(name: string): string {
  const words = name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+|(?=[A-Z][a-z])/).filter(Boolean);

  return (words.length > 1 ? words.slice(0, 2).map((w) => w[0]) : [name.slice(0, 2)]).join("").toUpperCase();
}

export const solutionHref = (id: string) => `/s/${encodeURIComponent(id)}`;

/** The newest commit of a stale analysis, for a tooltip: "<branch> is now at 3a2b1c0 (2 hours ago)". */
export function staleTitle(s: Exclude<Staleness, { state: "current" }>, revision: string | null, t: ScopedTranslator<"stale">, tf: ScopedTranslator<"format">): string {
  const now = t("nowAt", { branch: s.branch, revision: s.last.revision.slice(0, 7), ago: fAgo(s.last.date, tf) });

  return s.state === "behind" ? t("analysedAt", { revision: revision?.slice(0, 7) ?? "?", now }) : t("noLongerOn", { branch: s.branch, now });
}
