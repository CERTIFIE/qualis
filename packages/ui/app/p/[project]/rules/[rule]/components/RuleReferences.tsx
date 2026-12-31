import { Card } from "@/components/shared/Card";
import { CardBody } from "@/components/shared/CardBody";
import { References } from "@/components/rules/References";
import { CardHeader } from "@/components/shared/CardHeader";
import type { RuleCardProps } from "../types/rule-card-props";
import { useI18n } from "#i18n";

/** The sources of the rule, with how many there are. */
export function RuleReferences({ rule: { references } }: RuleCardProps) {
  const { t } = useI18n();

  return (
    <Card>
      <CardHeader
        title={t("rule.references")}
        action={<span className="text-xs text-faint">{references.length}</span>}
      />
      <CardBody>
        <References references={references} />
      </CardBody>
    </Card>
  );
}
