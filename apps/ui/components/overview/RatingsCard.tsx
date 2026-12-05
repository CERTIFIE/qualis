import Link from "next/link";
import type { ReactNode } from "react";
import { SEVERITY_LABEL } from "@/lib/vocab";
import { CardHeader } from "@/components/common/CardHeader";
import { Note } from "@/components/common/Note";
import { RatingBadge } from "@/components/common/RatingBadge";
import { RatingScale } from "@/components/common/RatingScale";
import { worstSeverity } from "@/lib/derive";
import { fInt, fPct } from "@/lib/format";
import { newQuery, scopeMeasures, type OverviewCardProps } from "./model";

/** Ratings card: reliability, security and maintainability with links to their issues. */
export function RatingsCard({ report, isNew, links }: OverviewCardProps) {
  const m = scopeMeasures(report, isNew);
  const nq = newQuery(isNew);
  const scoped = isNew ? report.issues.filter((i) => i.isNew) : report.issues;
  const issuesLink = (q: string) => links.issues?.(q);
  const rel = m.ratings.reliability;
  const sec = m.ratings.security;
  const mai = m.ratings.maintainability;
  const maybeLink = (q: string, text: string) => {
    const href = issuesLink(q);

    return href ? (
      <Link className="link" href={href}>
        {text}
      </Link>
    ) : (
      text
    );
  };
  const worstBug = worstSeverity(scoped, "bug");
  const ratingRow = (label: string, r: typeof rel, desc: ReactNode) => (
    <div className="rrow">
      <RatingBadge rating={r} size="lg" />
      <div className="min-w-0">
        <div className="lbl">{label}</div>
        <div className="d">{desc}</div>
      </div>
      <RatingScale rating={r} />
    </div>
  );

  return (
    <div className="card">
      <CardHeader title="Ratings" subtitle="A is best, E is worst" docs={{ href: "/docs/ratings", label: "How the ratings are computed" }} />
      {ratingRow(
        "Reliability",
        rel,
        <>
          {maybeLink(`type=bug${nq}`, `${fInt(m.issues.bugs)} bugs`)} · worst {worstBug ? SEVERITY_LABEL[worstBug].toLowerCase() : "none"}
        </>,
      )}
      {ratingRow(
        "Security",
        sec,
        <>
          {maybeLink(`type=vulnerability${nq}`, `${fInt(m.issues.vulnerabilities)} vulnerabilities`)} · {maybeLink(`type=security-hotspot${nq}`, `${fInt(m.issues.securityHotspots)} hotspots`)} to review
        </>,
      )}
      {ratingRow(
        "Maintainability",
        mai,
        <>
          {maybeLink(`type=code-smell${nq}`, `${fInt(m.issues.codeSmells)} code smells`)} · debt ratio {fPct(m.debtRatio, 2)}
        </>,
      )}
      <div className="p-4">
        <Note>Security hotspots need a manual review; they are counted but do not lower the security rating.</Note>
      </div>
    </div>
  );
}
