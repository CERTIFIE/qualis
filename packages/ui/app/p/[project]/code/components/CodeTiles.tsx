import { CardGrid } from "@/components/shared/CardGrid";
import { Activity, Gauge, Layers, Target } from "@/lib/icons";
import { Tile } from "@/components/shared/Tile";
import type { Aggregate } from "@/types/aggregate";
import { CodeTree } from "@/lib/code-tree";
import type { CodeView } from "@/lib/code-view";
import { useI18n } from "#i18n";
import type { I18n } from "@/lib/i18n/i18n";

/** Where the coverage of the folder comes from. */
function coverageNote({ notInReports, coverable }: Aggregate, { t }: I18n): string {
  if (notInReports) {
    return t("code.filesNotInReports", { count: notInReports });
  }

  return coverable ? t("code.lineCoverage") : t("code.noCoverage");
}

/** The measures of the folder shown. */
export function CodeTiles({ view: { total, folders } }: { view: CodeView }) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const folder = folders.at(-1);

  return (
    <CardGrid columns="4">
      <Tile
        icon={Layers}
        label={t("term.linesOfCode")}
        value={format.integer(total.ncloc)}
        sub={
          folder
            ? t("code.filesIn", { count: total.files, folder: folder.name })
            : t("count.files", { count: total.files })
        }
      />
      <Tile
        icon={Activity}
        label={t("term.complexity")}
        value={format.integer(total.complexity)}
        sub={t("code.cognitive", { value: total.cognitive })}
      />
      <Tile
        icon={Target}
        label={t("term.coverage")}
        value={format.percent(CodeTree.coverage(total))}
        sub={coverageNote(total, i18n)}
      />
      <Tile
        icon={Gauge}
        label={t("code.lowestMaintainability")}
        value={total.minMaintainability ?? "—"}
        sub={t("code.worstFunction")}
      />
    </CardGrid>
  );
}
