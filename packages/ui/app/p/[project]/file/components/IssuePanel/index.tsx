import type { Issue } from "@qualis/schema";
import { Looks } from "@/components/shared/lib/looks";
import { Note } from "@/components/shared/Note";
import type { FileView } from "@/lib/file-view";
import { PanelLooks } from "@/components/shared/lib/panel-looks";
import { IssueSummary } from "./components/IssueSummary";
import { RuleSections } from "@/components/rules/RuleSections";
import { useI18n } from "#i18n";

/** The panel beside the source when an issue is selected. */
export function IssuePanel({ view, issue }: { view: FileView; issue: Issue }) {
  const { t } = useI18n();
  const rule = view.ruleOf(issue);

  return (
    <aside className={`${Looks.CARD_SCROLLING} ${PanelLooks.PANEL}`} aria-label={t("issue.details")}>
      <IssueSummary view={view} issue={issue} />
      {rule ? (
        <RuleSections rule={rule} href={view.ruleLink(rule)} />
      ) : (
        <div className={PanelLooks.SECTION}>
          <Note>{t("issue.unknownRule", { rule: issue.ruleId })}</Note>
        </div>
      )}
    </aside>
  );
}
