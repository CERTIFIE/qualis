import { useTranslations } from "next-intl";
import type { ActiveRule } from "@qualis/schema";
import { SlidersHorizontal } from "@/components/icons";
import { CardHeader } from "@/components/common/CardHeader";
import { Empty } from "@/components/common/Empty";

/** Parameters of a rule with their default and effective values. */
export function RuleParameters({ rule }: { rule: ActiveRule }) {
  const t = useTranslations("rule.parameters");
  const params_ = rule.params ?? [];

  return (
    <div className="card">
      <CardHeader
        title={t("title")}
        subtitle={
          <>{t.rich("setIn", { id: rule.id, code: (chunks) => <code className="mono">{chunks}</code> })}</>
        }
      />
      {params_.length ? (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t("name")}</th>
                <th>{t("description")}</th>
                <th>{t("type")}</th>
                <th className="num">{t("default")}</th>
                <th className="num">{t("effective")}</th>
              </tr>
            </thead>
            <tbody>
              {params_.map((p) => {
                const value = rule.paramValues[p.name] ?? p.default;

                return (
                  <tr key={p.name}>
                    <td className="mono text-fg">{p.name}</td>
                    <td className="wrap" style={{ minWidth: 200 }}>
                      {p.description}
                    </td>
                    <td>{p.type}</td>
                    <td className="num tabular">{String(p.default)}</td>
                    <td className="num tabular">
                      <b>{String(value)}</b>
                      {value !== p.default && <span className="badge b-new ml-1.5">{t("changed")}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty icon={SlidersHorizontal} title={t("noneTitle")}>{t("none")}</Empty>
      )}
    </div>
  );
}
