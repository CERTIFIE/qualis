import { Code, GitBranch } from "@/lib/icons";
import { Tile } from "@/components/shared/Tile";
import type { OverviewView } from "@/lib/overview-view";
import { TrendDelta } from "./lib/trend-delta";
import { useI18n } from "#i18n";

/** The new lines, or all the lines of code with their trend. */
export function SizeTile({ view }: { view: OverviewView }) {
  const { t, format } = useI18n();
  const { newCode, overall } = view;

  if (newCode) {
    return (
      <Tile
        icon={GitBranch}
        label={t("overview.newLines")}
        value={format.integer(newCode.lines)}
        sub={t("count.linesOfCode", { count: newCode.ncloc })}
      />
    );
  }

  return (
    <Tile
      icon={Code}
      label={t("term.linesOfCode")}
      value={format.integer(overall.ncloc)}
      sub={`${t("count.files", { count: overall.files })} · ${t("count.functions", { count: overall.functions })}`}
      href={view.codeLink()}
      delta={TrendDelta.between(overall.ncloc, view.previous?.loc, false, (v) => format.integer(v))}
      trend={view.trend("loc")}
    />
  );
}
