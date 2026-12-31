import { Target } from "@/lib/icons";
import { CoverageMeter } from "@/components/shared/CoverageMeter";
import { PercentFigure } from "@/components/shared/PercentFigure";
import { Tile } from "@/components/shared/Tile";
import type { OverviewView } from "@/lib/overview-view";
import { TrendDelta } from "./lib/trend-delta";
import { useI18n } from "#i18n";
import type { I18n } from "@/lib/i18n/i18n";

/** Under the number: the target and the change when there are, else the parts of the coverage. */
function noteOf({ measures, overall, isNew, previous, coverageTarget }: OverviewView, { t, format }: I18n): string {
  const { coverage } = measures;

  if (!coverage) {
    return t("missing.coverageShort");
  }

  const current = overall.coverage?.coverage ?? null;
  const change =
    isNew || current === null
      ? null
      : TrendDelta.between(current, previous?.coverage ?? undefined, false, (v) =>
          t("coverage.points", { value: format.decimal(v) }),
        );
  const notes = [
    coverageTarget === null ? null : t("coverage.target", { target: format.plainPercent(coverageTarget) }),
    change?.text,
  ].filter(Boolean);

  return notes.length
    ? notes.join(" · ")
    : t("coverage.parts", {
        line: format.percent(coverage.lineCoverage),
        branch: format.percent(coverage.branchCoverage),
      });
}

export function CoverageTile({ view }: { view: OverviewView }) {
  const i18n = useI18n();
  const { t } = i18n;
  const label = view.isNew ? t("coverage.onNew") : t("term.coverage");
  const { coverage, lineCoverage = null, branchCoverage = null } = view.measures.coverage ?? {};
  const sub = noteOf(view, i18n);

  if (coverage === null || coverage === undefined) {
    return <Tile icon={Target} label={label} value="—" sub={sub} />;
  }

  return (
    <Tile
      icon={Target}
      label={label}
      value={<PercentFigure value={coverage} />}
      sub={sub}
      visual={
        <CoverageMeter coverage={coverage} line={lineCoverage} branch={branchCoverage} target={view.coverageTarget} />
      }
    />
  );
}
