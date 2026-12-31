import type { NoDuplicationsProps } from "./types/no-duplications-props";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

/** What was searched when no block is duplicated, so that a zero can be trusted. */
export function NoDuplications({ parameters, measures }: NoDuplicationsProps) {
  const { t } = useI18n();
  const tests = measures.testCode?.files ?? 0;

  return (
    <p className="text-[12.5px] text-faint">
      <Rich
        message={tests > 0 ? "duplications.searchedWithoutTests" : "duplications.searched"}
        params={{
          tokens: parameters.minTokens,
          lines: parameters.minLines,
          count: measures.files,
          size: t("count.linesOfCode", { count: measures.ncloc }),
          ...(tests > 0 && { tests: t("duplications.testsLeftOut", { count: tests }) }),
        }}
      />
    </p>
  );
}
