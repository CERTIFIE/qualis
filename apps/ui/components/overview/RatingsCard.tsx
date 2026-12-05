import { useTranslations } from "next-intl";
import Link from "next/link";
import type { ReactNode } from "react";
import { CardHeader } from "@/components/common/CardHeader";
import { Note } from "@/components/common/Note";
import { RatingBadge } from "@/components/common/RatingBadge";
import { RatingScale } from "@/components/common/RatingScale";
import { worstSeverity } from "@/lib/derive";
import { fInt, fPct } from "@/lib/format";
import { newQuery, scopeMeasures, type OverviewCardProps } from "./model";

/** Ratings card: reliability, security and maintainability with links to their issues. */
export function RatingsCard({ report, isNew, links }: OverviewCardProps) {
  const t = useTranslations("overview.ratings");
  const ts = useTranslations("vocab.severity");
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
      <CardHeader title={t("title")} subtitle={t("subtitle")} docs={{ href: "/docs/ratings", label: t("docs") }} />
      {ratingRow(
        t("reliability"),
        rel,
        <>
          {maybeLink(`type=bug${nq}`, t("bugs", { count: fInt(m.issues.bugs) }))} · {t("worst", { severity: worstBug ? ts(worstBug).toLowerCase() : t("none") })}
        </>,
      )}
      {ratingRow(
        t("security"),
        sec,
        <>
          {maybeLink(`type=vulnerability${nq}`, t("vulnerabilities", { count: fInt(m.issues.vulnerabilities) }))} · {maybeLink(`type=security-hotspot${nq}`, t("hotspots", { count: fInt(m.issues.securityHotspots) }))} {t("toReview")}
        </>,
      )}
      {ratingRow(
        t("maintainability"),
        mai,
        <>
          {maybeLink(`type=code-smell${nq}`, t("codeSmells", { count: fInt(m.issues.codeSmells) }))} · {t("debtRatio", { ratio: fPct(m.debtRatio, 2) })}
        </>,
      )}
      <div className="p-4">
        <Note>{t("hotspotNote")}</Note>
      </div>
    </div>
  );
}
