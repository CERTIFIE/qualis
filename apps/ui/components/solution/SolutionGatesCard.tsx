import Link from "next/link";
import { useTranslations } from "next-intl";
import { GateSummaryBadge } from "@/components/cards/GateSummaryBadge";
import { CardHeader } from "@/components/common/CardHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import type { SolutionMetrics } from "@/lib/solutions";
import type { ProjectView } from "@/lib/store";

/** Rank of a project in the gates card: failing first, then passing, then without analysis. */
const rank = (p: ProjectView) => (p.analyses[0]?.gate === "failed" ? 0 : p.analyses[0] ? 1 : 2);

/** The quality gate of each project of a solution, failing ones first. */
export function SolutionGatesCard({ projects, m }: { projects: ProjectView[]; m: SolutionMetrics }) {
  const t = useTranslations("solution.gates");

  return (
    <div className="card">
      <CardHeader title={t("title")} docs={{ href: "/docs/quality-gate", label: t("docs") }} subtitle={t("subtitle")} action={<GateSummaryBadge gate={m.gate} />} />
      <div className="card-bd py-1">
        {[...projects]
          .sort((a, b) => rank(a) - rank(b))
          .map((p) => (
            <div key={p.key} className="grow-row">
              <Link href={`/p/${encodeURIComponent(p.key)}`} className="nm hover:underline">
                {p.name}
              </Link>
              <span className="mono text-[11.5px] text-faint">{p.analyses[0]?.branch ?? ""}</span>
              <StatusBadge status={p.analyses[0]?.gate ?? "no-data"} {...(p.analyses[0] ? {} : { label: t("noAnalysis") })} />
            </div>
          ))}
      </div>
    </div>
  );
}
