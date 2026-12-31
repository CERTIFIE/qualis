import type { IssueType } from "@qualis/schema";
import Link from "next/link";
import { Looks } from "@/components/shared/lib/looks";
import { Card } from "@/components/shared/Card";
import { CardHeader } from "@/components/shared/CardHeader";
import { Note } from "@/components/shared/Note";
import type { OverviewView } from "@/lib/overview-view";
import { ReportFacts } from "@/lib/report-facts";
import { RatingRow } from "./RatingRow";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

/** The three ratings, with the counts they come from. */
export function RatingsCard({ view }: { view: OverviewView }) {
  const { t, format } = useI18n();
  const { issues, ratings, debtRatio } = view.measures;
  const linkTo = (type: IssueType) => (text: string) => (
    <Link className={Looks.LINK} href={view.issuesLink(type)}>
      {text}
    </Link>
  );
  const worstBug = ReportFacts.worstSeverity(view.issues, "bug");

  return (
    <Card>
      <CardHeader
        title={t("term.ratings")}
        subtitle={t("overview.ratingsScale")}
        docs={{ href: "/docs/ratings", label: t("help.ratings") }}
      />
      <RatingRow label={t("rating.reliability")} rating={ratings.reliability}>
        <Rich
          message="overview.reliability"
          params={{
            bugs: t("count.bugs", { count: issues.bugs }),
            severity: worstBug ? t(`severity.${worstBug}`).toLowerCase() : t("overview.noSeverity"),
          }}
          tags={{ bugs: linkTo("bug") }}
        />
      </RatingRow>
      <RatingRow label={t("rating.security")} rating={ratings.security}>
        <Rich
          message="overview.security"
          params={{
            vulnerabilities: t("count.vulnerabilities", { count: issues.vulnerabilities }),
            hotspots: t("count.hotspots", { count: issues.securityHotspots }),
          }}
          tags={{ vulnerabilities: linkTo("vulnerability"), hotspots: linkTo("security-hotspot") }}
        />
      </RatingRow>
      <RatingRow label={t("rating.maintainability")} rating={ratings.maintainability}>
        <Rich
          message="overview.maintainability"
          params={{
            smells: t("count.codeSmells", { count: issues.codeSmells }),
            ratio: format.percent(debtRatio, 2),
          }}
          tags={{ smells: linkTo("code-smell") }}
        />
      </RatingRow>
      <div className="p-4">
        <Note>{t("overview.hotspotsNote")}</Note>
      </div>
    </Card>
  );
}
