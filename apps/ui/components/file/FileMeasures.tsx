import { useTranslations } from "next-intl";
import { TriangleAlert } from "@/components/icons";
import { fDebt, fInt, fPct } from "@/lib/format";
import type { FileView } from "@/lib/file-view";

/** Measures of the file: size, issues, debt, coverage, complexity, maintainability and duplication. */
export function FileMeasures({ view }: { view: FileView }) {
  const t = useTranslations("file.measures");
  const { file, dupLines, cov } = view;

  return (
    <div className="measures-strip mt">
      <div>
        <div className="l">{t("linesOfCode")}</div>
        <div className="v tabular">
          {fInt(file.measures.ncloc)} <span className="text-xs font-normal text-faint">/ {fInt(file.measures.lines)}</span>
        </div>
      </div>
      <div>
        <div className="l">{t("issues")}</div>
        <div className="v tabular">{fInt(file.measures.issues)}</div>
      </div>
      <div>
        <div className="l">{t("debt")}</div>
        <div className="v tabular">{fDebt(file.measures.technicalDebtMinutes)}</div>
      </div>
      <div>
        <div className="l">{t("coverage")}</div>
        <div className="v tabular">
          {file.coverage ? fPct(cov) : <span className="text-faint">—</span>}
          {file.coverage?.notInReports && <TriangleAlert aria-label={t("notInReports")} className="size-3.5 text-warning" strokeWidth={1.75} />}
        </div>
      </div>
      <div>
        <div className="l">{t("complexity")}</div>
        <div className="v tabular">
          {fInt(file.measures.complexity)} <span className="text-xs font-normal text-faint">{t("cognitive", { value: fInt(file.measures.cognitiveComplexity) })}</span>
        </div>
      </div>
      <div>
        <div className="l">{t("minMaintainability")}</div>
        <div className="v tabular">{file.measures.maintainabilityIndex ?? "—"}</div>
      </div>
      <div>
        <div className="l">{t("duplicatedLines")}</div>
        <div className="v tabular">{fInt(dupLines)}</div>
      </div>
    </div>
  );
}
