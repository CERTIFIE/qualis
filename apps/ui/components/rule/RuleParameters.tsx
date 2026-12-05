
import type { ActiveRule } from "@qualis/schema";
import { SlidersHorizontal } from "@/components/icons";
import { CardHeader } from "@/components/common/CardHeader";
import { Empty } from "@/components/common/Empty";

/** Parameters of a rule with their default and effective values. */
export function RuleParameters({ rule }: { rule: ActiveRule }) {
  const params_ = rule.params ?? [];

  return (
    <div className="card">
      <CardHeader
        title="Parameters"
        subtitle={
          <>
            Set in <code className="mono">rules[&quot;{rule.id}&quot;].params</code>
          </>
        }
      />
      {params_.length ? (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Name</th>
                <th>Description</th>
                <th>Type</th>
                <th className="num">Default</th>
                <th className="num">Effective</th>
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
                      {value !== p.default && <span className="badge b-new ml-1.5">changed</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty icon={SlidersHorizontal} title="No parameters">This rule has nothing to configure besides severity, exclusions and on/off.</Empty>
      )}
    </div>
  );
}
