import Link from "next/link";
import { Facts } from "@/components/shared/Facts";
import { Looks } from "@/components/shared/lib/looks";
import { Info } from "@/lib/icons";
import { Note } from "@/components/shared/Note";
import type { FileView } from "@/lib/file-view";
import type { SourceResult } from "@/lib/projects/source-reader";
import { Vocabulary } from "@/lib/vocabulary";
import { PanelLooks } from "@/components/shared/lib/panel-looks";
import { ComplexFunctions } from "./components/ComplexFunctions";
import { FileDuplications } from "./components/FileDuplications";
import { PanelSection } from "@/components/shared/PanelSection";
import { useI18n } from "#i18n";

/** The panel beside the source when no issue is selected. */
export function FilePanel({ view, source }: { view: FileView; source: SourceResult }) {
  const { t } = useI18n();
  const { file, issues } = view;
  const [first] = issues;

  return (
    <aside className={`${Looks.CARD_SCROLLING} ${PanelLooks.PANEL}`} aria-label={t("file.details")}>
      <PanelSection title={t("file.file")}>
        <Facts isNarrow>
          <div>
            <dt>{t("file.language")}</dt>
            <dd>
              {Vocabulary.LANGUAGE[file.language]?.name ?? file.language}{" "}
              <span className="text-faint">· {t("file.plugin", { plugin: file.plugin })}</span>
            </dd>
          </div>
          <div>
            <dt>{t("file.functions")}</dt>
            <dd className="tabular-nums">
              {t("count.functions", { count: file.measures.functions })} ·{" "}
              {t("count.classes", { count: file.measures.classes })}
            </dd>
          </div>
          <div>
            <dt>{t("file.comments")}</dt>
            <dd className="tabular-nums">{t("count.lines", { count: file.measures.commentLines })}</dd>
          </div>
          <div>
            <dt>{t("file.statements")}</dt>
            <dd className="tabular-nums">{file.measures.statements}</dd>
          </div>
        </Facts>
      </PanelSection>
      {first && (
        <PanelSection title={t("term.issues")}>
          <div className={`${Looks.PROSE} mb-2`}>{t("file.selectIssue")}</div>
          <Link className={Looks.BUTTON_SMALL} href={view.issueLink(first)} scroll={false}>
            {t("file.firstIssue", { line: String(first.range.startLine) })}
          </Link>
        </PanelSection>
      )}
      <ComplexFunctions view={view} />
      <FileDuplications view={view} />
      {!("text" in source) && (
        <div className={PanelLooks.SECTION}>
          <Note icon={Info}>{source.mode === "no-folder" ? t("file.noSource") : t("file.unreadable")}</Note>
        </div>
      )}
    </aside>
  );
}
