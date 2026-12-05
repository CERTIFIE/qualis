import { useTranslations } from "next-intl";
import type { ActiveRule } from "@qualis/schema";
import { CardHeader } from "@/components/common/CardHeader";
import { SeverityBadge } from "@/components/common/SeverityBadge";
import { fDebt } from "@/lib/format";

/** Details of a rule: source, type, severity, effort and default state. */
export function RuleDetails({ rule }: { rule: ActiveRule }) {
  const t = useTranslations("rule.details");
  const tv = useTranslations("vocab");
  const overridden = rule.severity !== rule.defaultSeverity;

  return (
    <div className="card">
      <CardHeader title={t("title")} />
      <div className="card-bd py-1">
        <dl className="kv narrow">
          {rule.external ? (
            <>
              <div>
                <dt>{t("source")}</dt>
                <dd>
                  {rule.external.tool} <span className="text-faint">· {t("imported")}</span>
                </dd>
              </div>
              <div>
                <dt>{t("toolRule")}</dt>
                <dd className="mono">
                  {rule.external.helpUri?.startsWith("https://") ? (
                    <a className="link" href={rule.external.helpUri} target="_blank" rel="noreferrer">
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
              <dt>{t("plugin")}</dt>
              <dd className="mono">{rule.plugin}</dd>
            </div>
          )}
          <div>
            <dt>{t("type")}</dt>
            <dd>
              {tv(`type.${rule.type}.label`)} <span className="text-faint">→ {tv(`type.${rule.type}.characteristic`)}</span>
            </dd>
          </div>
          <div>
            <dt>{t("severity")}</dt>
            <dd>
              <SeverityBadge severity={rule.severity} /> <span className="text-faint">{overridden ? t("overrides", { severity: tv(`severity.${rule.defaultSeverity}`) }) : t("default")}</span>
            </dd>
          </div>
          <div>
            <dt>{t("effort")}</dt>
            <dd>{t("perIssue", { effort: fDebt(rule.effortMinutes) })}</dd>
          </div>
          <div>
            <dt>{t("enabledByDefault")}</dt>
            <dd>{rule.enabledByDefault ? t("yes") : t("no")}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
