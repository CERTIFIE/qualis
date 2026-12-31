import { Bug } from "@/lib/icons";
import { Tile } from "@/components/shared/Tile";
import type { OverviewView } from "@/lib/overview-view";
import { TrendDelta } from "./lib/trend-delta";
import { useI18n } from "#i18n";

/** The number of issues; on overall code with its trend. */
export function IssuesTile({ view }: { view: OverviewView }) {
  const { t, format } = useI18n();
  const { total, bugs, vulnerabilities } = view.measures.issues;
  const href = view.issuesLink();
  // A single one is named for what it is; more are counted together.
  const one = bugs === 1 ? "count.bugs" : "count.vulnerabilities";
  const count = bugs + vulnerabilities;
  const sub = t(count === 1 ? one : "count.bugsAndVulnerabilities", { count });

  if (view.isNew) {
    return <Tile icon={Bug} label={t("overview.newIssues")} value={format.integer(total)} sub={sub} href={href} />;
  }

  return (
    <Tile
      icon={Bug}
      label={t("term.issues")}
      value={format.integer(total)}
      sub={sub}
      href={href}
      delta={TrendDelta.between(total, view.previous?.issues, true, (v) => format.integer(v))}
      trend={view.trend("issues")}
      better="lower"
    />
  );
}
