
import type { ActiveRule } from "@qualis/schema";
import { CardHeader } from "@/components/common/CardHeader";
import { SeverityBadge } from "@/components/common/SeverityBadge";
import { fDebt } from "@/lib/format";
import { SEVERITY_LABEL, TYPE_LABEL } from "@/lib/vocab";

/** Details of a rule: source, type, severity, effort and default state. */
export function RuleDetails({ rule }: { rule: ActiveRule }) {
  const overridden = rule.severity !== rule.defaultSeverity;

  return (
    <div className="card">
      <CardHeader title="Details" />
      <div className="card-bd py-1">
        <dl className="kv narrow">
          {rule.external ? (
            <>
              <div>
                <dt>Source</dt>
                <dd>
                  {rule.external.tool} <span className="text-faint">· imported report</span>
                </dd>
              </div>
              <div>
                <dt>Tool rule</dt>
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
              <dt>Plugin</dt>
              <dd className="mono">{rule.plugin}</dd>
            </div>
          )}
          <div>
            <dt>Type</dt>
            <dd>
              {TYPE_LABEL[rule.type].label} <span className="text-faint">→ {TYPE_LABEL[rule.type].characteristic}</span>
            </dd>
          </div>
          <div>
            <dt>Severity</dt>
            <dd>
              <SeverityBadge severity={rule.severity} /> <span className="text-faint">{overridden ? `overrides ${SEVERITY_LABEL[rule.defaultSeverity]}` : "default"}</span>
            </dd>
          </div>
          <div>
            <dt>Effort</dt>
            <dd>{fDebt(rule.effortMinutes)} per issue</dd>
          </div>
          <div>
            <dt>Enabled by default</dt>
            <dd>{rule.enabledByDefault ? "Yes" : "No"}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
