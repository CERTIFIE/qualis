import { Facts } from "@/components/shared/Facts";
import { Looks } from "@/components/shared/lib/looks";
import { Card } from "@/components/shared/Card";
import { CardBody } from "@/components/shared/CardBody";
import { CardHeader } from "@/components/shared/CardHeader";
import { SeverityBadge } from "@/components/shared/SeverityBadge";
import type { RuleCardProps } from "../types/rule-card-props";
import { useI18n } from "#i18n";

/** Where a rule comes from (its plugin, or the tool of an imported report), its type, severity and effort. */
export function RuleDetails({ rule }: RuleCardProps) {
  const { t, format } = useI18n();
  const overridden = rule.severity !== rule.defaultSeverity;

  return (
    <Card>
      <CardHeader title={t("rule.details")} />
      <CardBody className="py-1">
        <Facts isNarrow>
          {rule.external ? (
            <>
              <div>
                <dt>{t("rule.source")}</dt>
                <dd>
                  {rule.external.tool} <span className="text-faint">· {t("rule.imported")}</span>
                </dd>
              </div>
              <div>
                <dt>{t("rule.toolRule")}</dt>
                <dd className="font-mono no-ligatures">
                  {rule.external.helpUri?.startsWith("https://") ? (
                    <a className={Looks.LINK} href={rule.external.helpUri} target="_blank" rel="noreferrer">
                      {rule.external.ruleId}
                    </a>
                  ) : (
                    rule.external.ruleId
                  )}
                </dd>
              </div>
            </>
          ) : (
            <div>
              <dt>{t("term.plugin")}</dt>
              <dd className="font-mono no-ligatures">{rule.plugin}</dd>
            </div>
          )}
          <div>
            <dt>{t("term.type")}</dt>
            <dd>
              {t(`type.${rule.type}.label`)}{" "}
              <span className="text-faint">→ {t(`type.${rule.type}.characteristic`)}</span>
            </dd>
          </div>
          <div>
            <dt>{t("term.severity")}</dt>
            <dd>
              <SeverityBadge severity={rule.severity} />{" "}
              <span className="text-faint">
                {overridden
                  ? t("rule.overrides", { severity: t(`severity.${rule.defaultSeverity}`) })
                  : t("rule.isDefault")}
              </span>
            </dd>
          </div>
          <div>
            <dt>{t("term.effort")}</dt>
            <dd>{t("rule.effort", { effort: format.debt(rule.effortMinutes) })}</dd>
          </div>
          <div>
            <dt>{t("rule.enabled")}</dt>
            <dd>{rule.enabledByDefault ? t("rule.yes") : t("rule.no")}</dd>
          </div>
        </Facts>
      </CardBody>
    </Card>
  );
}
