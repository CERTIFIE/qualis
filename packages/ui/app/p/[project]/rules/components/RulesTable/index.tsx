import { DataTable } from "@/components/shared/DataTable";
import { BookOpen } from "@/lib/icons";
import { Empty } from "@/components/shared/Empty";
import type { RulesView } from "@/lib/rules-view";
import { RuleRow } from "./components/RuleRow";
import { useI18n } from "#i18n";

/** Rules listed at most: a search finds the others. */
const LIMIT = 100;

export function RulesTable({ view }: { view: RulesView }) {
  const { t } = useI18n();
  const { rules } = view;

  if (!rules.length) {
    return (
      <Empty icon={BookOpen} title={t("rules.none")}>
        {t("rules.noneHint")}
      </Empty>
    );
  }

  return (
    <>
      <DataTable>
        <thead>
          <tr>
            <th>{t("term.rule")}</th>
            <th>{t("term.type")}</th>
            <th>{t("term.severity")}</th>
            <th>{t("term.plugin")}</th>
            <th className="text-right">{t("term.effort")}</th>
            <th className="text-right">{t("term.issues")}</th>
          </tr>
        </thead>
        <tbody>
          {rules.slice(0, LIMIT).map((rule) => (
            <RuleRow key={rule.id} view={view} rule={rule} />
          ))}
        </tbody>
      </DataTable>
      {rules.length > LIMIT && (
        <div className="border-t border-line px-4 py-3 text-xs text-faint">
          {t("rules.showing", { shown: LIMIT, total: rules.length })}
        </div>
      )}
    </>
  );
}
