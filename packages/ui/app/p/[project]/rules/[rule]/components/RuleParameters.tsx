import { Badge } from "@/components/shared/Badge";
import { DataTable } from "@/components/shared/DataTable";
import { Card } from "@/components/shared/Card";
import { SlidersHorizontal } from "@/lib/icons";
import { CardHeader } from "@/components/shared/CardHeader";
import { Empty } from "@/components/shared/Empty";
import type { RuleCardProps } from "../types/rule-card-props";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

/** The parameters of a rule, with their default and effective values. */
export function RuleParameters({ rule }: RuleCardProps) {
  const { t } = useI18n();
  const params = rule.params ?? [];

  return (
    <Card>
      <CardHeader
        title={t("rule.parameters")}
        subtitle={<Rich message="rule.setIn" params={{ path: `rules["${rule.id}"].params` }} />}
      />
      {params.length ? (
        <DataTable>
          <thead>
            <tr>
              <th>{t("rule.name")}</th>
              <th>{t("rule.description")}</th>
              <th>{t("term.type")}</th>
              <th className="text-right">{t("rule.default")}</th>
              <th className="text-right">{t("rule.effective")}</th>
            </tr>
          </thead>
          <tbody>
            {params.map((p) => {
              const value = rule.paramValues[p.name] ?? p.default;

              return (
                <tr key={p.name}>
                  <td className="font-mono no-ligatures text-fg">{p.name}</td>
                  <td className="whitespace-normal phone:px-4 phone:py-0 min-w-[200px]">{p.description}</td>
                  <td>{p.type}</td>
                  <td className="text-right tabular-nums">{String(p.default)}</td>
                  <td className="text-right tabular-nums">
                    <b>{String(value)}</b>
                    {value !== p.default && (
                      <Badge tone="new" className="ml-1.5">
                        {t("rule.changed")}
                      </Badge>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
      ) : (
        <Empty icon={SlidersHorizontal} title={t("rule.noParameters")}>
          {t("rule.noParametersHint")}
        </Empty>
      )}
    </Card>
  );
}
