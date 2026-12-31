import type { ActiveRule } from "@qualis/schema";
import Link from "next/link";
import { Looks } from "@/components/shared/lib/looks";
import { SeverityBadge } from "@/components/shared/SeverityBadge";
import { TypeBadge } from "@/components/shared/TypeBadge";
import type { RulesView } from "@/lib/rules-view";
import { useI18n } from "#i18n";

export function RuleRow({ view, rule }: { view: RulesView; rule: ActiveRule }) {
  const { t, format } = useI18n();
  const issues = view.issuesOf(rule.id);
  const superseded = rule.supersedes?.length ?? 0;

  return (
    <tr>
      <td className="whitespace-normal phone:px-4 phone:py-0 min-w-[280px]">
        <Link className={`${Looks.ROW_LINK} font-medium`} href={view.ruleLink(rule.id)}>
          {rule.name}
        </Link>
        <div className="font-mono no-ligatures text-[11.5px] text-faint">
          {rule.id}
          {superseded > 0 && ` · ${t("rules.supersedes", { count: superseded })}`}
        </div>
      </td>
      <td>
        <TypeBadge type={rule.type} />
      </td>
      <td>
        <SeverityBadge severity={rule.severity} />
      </td>
      <td className="font-mono no-ligatures text-xs">{rule.plugin}</td>
      <td className="text-right tabular-nums">{format.debt(rule.effortMinutes)}</td>
      <td className="text-right tabular-nums">
        {issues ? <b>{format.integer(issues)}</b> : <span className="text-faint">0</span>}
      </td>
    </tr>
  );
}
