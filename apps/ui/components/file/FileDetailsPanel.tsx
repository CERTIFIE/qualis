import { useTranslations } from "next-intl";
import Link from "next/link";
import { Info } from "@/components/icons";
import { Note } from "@/components/common/Note";
import type { FileView } from "@/lib/file-view";
import { projectHref } from "@/lib/project";

/** Side panel of the file when no issue is selected: details, functions and duplications. */
export function FileDetailsPanel({ view }: { view: FileView }) {
  const t = useTranslations("file.details");
  const { slug, analysisParam, project, file, path, fileIssues, issueHref, lineHref, dups, hasSource, lang, functions } = view;

  return (
    <aside className="card panel" aria-label={t("label")}>
      <div className="panel-sec">
        <h3>{t("file")}</h3>
        <dl className="kv narrow">
          <div>
            <dt>{t("language")}</dt>
            <dd>
              {lang} <span className="text-faint">· {t("plugin", { plugin: file.plugin })}</span>
            </dd>
          </div>
          <div>
            <dt>{t("functions")}</dt>
            <dd className="tabular">
              {t("functionsClasses", { functions: file.measures.functions, classes: file.measures.classes })}
            </dd>
          </div>
          <div>
            <dt>{t("comments")}</dt>
            <dd className="tabular">{t("lines", { count: file.measures.commentLines })}</dd>
          </div>
          <div>
            <dt>{t("statements")}</dt>
            <dd className="tabular">{file.measures.statements}</dd>
          </div>
        </dl>
      </div>
      {fileIssues.length > 0 && (
        <div className="panel-sec">
          <h3>{t("issues")}</h3>
          <div className="prose mb-2">{t("selectIssue")}</div>
          <Link className="btn sm" href={issueHref(fileIssues[0]!)} scroll={false}>
            {t("firstIssue", { line: fileIssues[0]!.range.startLine })}
          </Link>
        </div>
      )}
      {functions.length > 0 && (
        <div className="panel-sec">
          <h3>{t("complexFunctions")}</h3>
          <ul className="fnlist">
            {functions.map((fn) => (
              <li key={`${fn.name}:${fn.range.startLine}`}>
                <Link href={lineHref(fn.range.startLine)} scroll={false}>
                  <span className="mono">{fn.name}</span>
                  <span className="tabular text-faint" title={t("ccTitle")}>
                    {t("ccValue", { cc: fn.complexity, cognitive: fn.cognitiveComplexity })}
                  </span>
                  <span className="tabular" title={t("miTitle")}>
                    {t("miValue", { mi: fn.maintainabilityIndex ?? "—" })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {dups.length > 0 && (
        <div className="panel-sec">
          <h3>{t("duplications")}</h3>
          {dups.map((d) => (
            <div key={`${d.group.id}:${d.startLine}`} className="mb-2 text-xs">
              <div className="text-faint">
                {t("duplicatedIn", { start: d.startLine, end: d.endLine, tokens: d.group.tokens })}
              </div>
              {d.group.occurrences
                .filter((o) => o.path !== path || o.startLine !== d.startLine)
                .map((o) => (
                  <Link key={`${o.path}:${o.startLine}`} className="mono block py-0.5 text-fg hover:underline" href={projectHref(slug, "file", { a: analysisParam, path: o.path, line: o.startLine })}>
                    {o.path}:{o.startLine}–{o.endLine}
                  </Link>
                ))}
            </div>
          ))}
        </div>
      )}
      {!hasSource && (
        <div className="panel-sec">
          <Note icon={Info}>{project.folder ? t("notReadable") : t("linkFolder")}</Note>
        </div>
      )}
    </aside>
  );
}
