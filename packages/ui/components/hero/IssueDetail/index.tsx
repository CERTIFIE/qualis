import Link from "next/link";
import { Suspense } from "react";
import { RuleSections } from "@/components/rules/RuleSections";
import { Badge } from "@/components/shared/Badge";
import { InlineCode } from "@/components/shared/InlineCode";
import { Looks } from "@/components/shared/lib/looks";
import { PanelLooks } from "@/components/shared/lib/panel-looks";
import { Note } from "@/components/shared/Note";
import { SeverityBadge } from "@/components/shared/SeverityBadge";
import { TypeBadge } from "@/components/shared/TypeBadge";
import { X } from "@/lib/icons";
import { ProjectLinks } from "@/lib/project-links";
import { BringIntoView } from "./components/BringIntoView";
import { IssueCode } from "./components/IssueCode";
import type { IssueDetailProps } from "./types/issue-detail-props";
import { useI18n } from "#i18n";

/** An issue beside the list: what it says, its lines, and its rule. */
export function IssueDetail({ loaded, issue, closeHref }: IssueDetailProps) {
  const { t, format } = useI18n();
  const { project, report, analysisParam: a } = loaded;
  const { path, range, ruleId } = issue;
  const file = report.files.find((f) => f.path === path);
  const rule = report.rules.find((r) => r.id === ruleId);
  const fileHref = ProjectLinks.to(project.key, "file", { a, path, issue: issue.id, from: "issues" });
  const ruleHref = ProjectLinks.to(project.key, `rules/${encodeURIComponent(ruleId)}`, { a });

  return (
    <aside className={`${Looks.CARD_SCROLLING} ${PanelLooks.PANEL}`} aria-label={t("issue.details")}>
      <BringIntoView key={issue.id} />
      <div className={PanelLooks.SECTION}>
        <div className="flex items-start justify-between gap-3">
          <h2 className={`${Looks.CODE_BOX} text-[18px] leading-snug font-semibold tracking-[-0.01em] wrap-anywhere`}>
            <InlineCode text={issue.message} />
          </h2>
          <Link href={closeHref} scroll={false} aria-label={t("issue.close")} className={Looks.BUTTON_SMALL}>
            <X aria-hidden />
          </Link>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] text-faint">
          <SeverityBadge severity={issue.severity} />
          <TypeBadge type={issue.type} />
          {issue.isNew && <Badge tone="new">{t("issue.new")}</Badge>}
          <span>{t("issue.toFix", { effort: format.debt(issue.effortMinutes) })}</span>
        </div>
        <Link href={fileHref} className={`${Looks.LINK} mt-3 inline-block font-mono text-[12.5px] wrap-anywhere`}>
          {path}:{range.startLine}
        </Link>
        {file && (
          <Suspense>
            <IssueCode loaded={loaded} issue={issue} file={file} />
          </Suspense>
        )}
        <div className="mt-3.5 flex flex-wrap gap-2">
          <Link href={fileHref} className={Looks.BUTTON_PRIMARY}>
            {t("issue.openFile")}
          </Link>
          {rule && (
            <Link href={ruleHref} className={Looks.BUTTON}>
              {t("issue.seeRule")}
            </Link>
          )}
        </div>
      </div>
      {rule ? (
        <RuleSections rule={rule} href={ruleHref} />
      ) : (
        <div className={PanelLooks.SECTION}>
          <Note>{t("issue.unknownRule", { rule: ruleId })}</Note>
        </div>
      )}
    </aside>
  );
}
