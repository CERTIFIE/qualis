import type { FileReport } from "@qualis/schema";
import { TriangleAlert } from "@/lib/icons";
import { ReportFacts } from "@/lib/report-facts";
import { FileMeasure } from "./components/FileMeasure";
import { useI18n } from "#i18n";

/** The measures of the file, on one strip. */
export function FileMeasures({ file }: { file: FileReport }) {
  const { t, format } = useI18n();
  const { measures, coverage } = file;

  return (
    <div className="mt-3.5 grid grid-cols-[repeat(auto-fit,minmax(128px,1fr))] gap-2.5 phone:gap-2">
      <FileMeasure label={t("term.linesOfCode")}>
        {format.integer(measures.ncloc)}{" "}
        <span className="text-xs font-normal text-faint">/ {format.integer(measures.lines)}</span>
      </FileMeasure>
      <FileMeasure label={t("term.issues")}>{format.integer(measures.issues)}</FileMeasure>
      <FileMeasure label={t("term.technicalDebt")}>{format.debt(measures.technicalDebtMinutes)}</FileMeasure>
      <FileMeasure label={t("term.coverage")}>
        {coverage ? format.percent(ReportFacts.lineCoverage(file)) : <span className="text-faint">—</span>}
        {coverage?.notInReports && (
          <TriangleAlert aria-label={t("file.notInReports")} className="size-3.5 text-warning" strokeWidth={1.75} />
        )}
      </FileMeasure>
      <FileMeasure label={t("term.complexity")}>
        {format.integer(measures.complexity)}{" "}
        <span className="text-xs font-normal text-faint">
          {t("file.cognitive", { value: measures.cognitiveComplexity })}
        </span>
      </FileMeasure>
      <FileMeasure label={t("file.minMaintainability")}>{measures.maintainabilityIndex ?? "—"}</FileMeasure>
      <FileMeasure label={t("term.duplicatedLines")}>{format.integer(measures.duplicatedLines)}</FileMeasure>
    </div>
  );
}
