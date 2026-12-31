import type { Report } from "@qualis/schema";
import { Stack } from "@/components/shared/Stack";
import { ReportFacts } from "@/lib/report-facts";
import { Vocabulary } from "@/lib/vocabulary";
import { useI18n } from "#i18n";

/** The lines of code by language. */
export function Languages({ report }: { report: Report }) {
  const { t } = useI18n();
  const rows = ReportFacts.languages(report.files).map(({ id, ncloc, files }) => {
    const { name, color } = Vocabulary.LANGUAGE[id] ?? { name: id, color: "bg-fill-quiet" };

    return {
      key: id,
      label: (
        <>
          {name} <span className="text-faint">{t("count.files", { count: files })}</span>
        </>
      ),
      text: name,
      value: ncloc,
      color,
    };
  });

  return <Stack label={t("analysis.linesByLanguage")} total={report.measures.overall.ncloc} rows={rows} />;
}
