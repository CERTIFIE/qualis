import { useTranslations } from "next-intl";
import { rich } from "@/i18n/rich";
import Link from "next/link";
import { CircleCheck, EyeOff } from "@/components/icons";
import { TYPE_ICON } from "@/components/ui";
import { Empty } from "@/components/common/Empty";
import { SeverityBadge } from "@/components/common/SeverityBadge";
import { TypeBadge } from "@/components/common/TypeBadge";
import { InlineCode } from "@/components/common/InlineCode";
import { fDebt, fInt, fPct } from "@/lib/format";
import type { FileView } from "@/lib/file-view";

/** Shown when the source is not available: why, then the issues and coverage by line. */
export function NoSourceCard({ view }: { view: FileView }) {
  const t = useTranslations("file.noSource");
  const { file, path, fileIssues, issueHref, cov, src } = view;

  return (
    <div className="card">
      <Empty icon={EyeOff} title={t("title")}>
        {src.mode === "no-folder" ? (
          t.rich("noFolder", rich)
        ) : src.mode === "missing" && src.reason === "too-large" ? (
          t.rich("tooLarge", { path: src.path, ...rich })
        ) : src.mode === "missing" && src.reason === "binary" ? (
          t.rich("binary", { path: src.path, ...rich })
        ) : (
          t.rich("gone", { path: src.mode === "missing" ? src.path : path, ...rich })
        )}
      </Empty>
      <div className="card-hd border-t border-line">
        <h2>{t("issues")}</h2>
        <span className="text-faint">{fileIssues.length}</span>
      </div>
      {fileIssues.length ? (
        fileIssues.map((i) => {
          const Icon = TYPE_ICON[i.type];

          return (
            <div key={i.id} className="iss">
              <span className={`ic ty-${i.type}`}>
                <Icon aria-hidden strokeWidth={1.75} />
              </span>
              <Link className="msg" href={issueHref(i)} scroll={false}>
                <InlineCode text={i.message} />
              </Link>
              <div className="side">
                <SeverityBadge severity={i.severity} />
              </div>
              <div className="meta">
                <TypeBadge type={i.type} />
                <span className="mono">
                  {t("line", { line: i.range.startLine })}
                  {i.range.endLine !== i.range.startLine && `–${i.range.endLine}`}, {t("column", { column: i.range.startColumn })}
                </span>
                <span className="mono">{i.ruleId}</span>
                <span>{fDebt(i.effortMinutes)}</span>
              </div>
            </div>
          );
        })
      ) : (
        <Empty icon={CircleCheck} title={t("noIssuesTitle")}>{t("noIssues")}</Empty>
      )}
      {file.coverage && (
        <>
          <div className="card-hd border-t border-line">
            <h2>{t("coverage")}</h2>
            <span className="tabular">{fPct(cov)}</span>
          </div>
          <div className="card-bd text-[13px] text-muted">
            {t("coverageLines", { covered: fInt(file.coverage.coveredLines.length), uncovered: fInt(file.coverage.uncoveredLines.length), partial: fInt(file.coverage.partialLines.length) })}
            {file.coverage.notInReports && ` · ${t("notInReports")}`}.
          </div>
        </>
      )}
    </div>
  );
}
