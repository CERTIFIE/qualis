import { useTranslations } from "next-intl";
import { Activity, Gauge, Layers, Target } from "@/components/icons";
import { Tile } from "@/components/common/Tile";
import { aggregateCoverage } from "@/lib/derive";
import type { CodeView } from "@/lib/code-view";
import { fInt, fPct } from "@/lib/format";

/** Totals of the folder shown: size, complexity, coverage and the lowest maintainability. */
export function CodeTiles({ view }: { view: CodeView }) {
  const t = useTranslations("code.tiles");
  const { total, dir, segs } = view;

  return (
    <div className="cards g4">
      <Tile icon={Layers} label={t("linesOfCode")} value={fInt(total.ncloc)} sub={dir ? t("filesIn", { count: fInt(total.files), dir: segs[segs.length - 1] ?? "" }) : t("files", { count: fInt(total.files) })} />
      <Tile icon={Activity} label={t("complexity")} value={fInt(total.complexity)} sub={t("cognitive", { count: fInt(total.cognitive) })} />
      <Tile icon={Target} label={t("coverage")} value={fPct(aggregateCoverage(total))} sub={total.notInReports ? t("notInReports", { count: total.notInReports }) : total.coverable ? t("lineCoverage") : t("noCoverage")} />
      <Tile icon={Gauge} label={t("lowestMaintainability")} value={total.minMaintainability ?? "—"} sub={t("lowestMaintainabilitySub")} />
    </div>
  );
}
