import type { RuleDefinition } from "@qualis/schema";
import { ClassNames } from "@/lib/class-names";
import { CodeExample } from "./components/CodeExample";
import { useI18n } from "#i18n";

/** The examples of a rule, side by side where there is room unless `stacked`. */
export function CodeExamples({ rule, stacked }: { rule: RuleDefinition; stacked?: boolean }) {
  const { t } = useI18n();

  return (
    <div className={ClassNames.join("grid gap-3", !stacked && "md:grid-cols-2")}>
      {rule.noncompliantExample && (
        <CodeExample label={t("rule.noncompliant")} tone="bad" code={rule.noncompliantExample} />
      )}
      {rule.compliantExample && <CodeExample label={t("rule.compliant")} tone="good" code={rule.compliantExample} />}
    </div>
  );
}
