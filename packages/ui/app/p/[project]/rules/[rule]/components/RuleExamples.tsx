import { Card } from "@/components/shared/Card";
import { CardBody } from "@/components/shared/CardBody";
import { CodeExamples } from "@/components/rules/CodeExamples";
import { CardHeader } from "@/components/shared/CardHeader";
import type { RuleCardProps } from "../types/rule-card-props";
import { useI18n } from "#i18n";

/** The examples of the rule, or that it has none. */
export function RuleExamples({ rule }: RuleCardProps) {
  const { t } = useI18n();

  return (
    <Card>
      <CardHeader title={t("rule.examples")} />
      <CardBody>
        {rule.noncompliantExample || rule.compliantExample ? (
          <CodeExamples rule={rule} />
        ) : (
          <div className="text-[13px] text-faint">
            {t(rule.references.length > 0 ? "rule.noExamplesButReferences" : "rule.noExamples")}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
