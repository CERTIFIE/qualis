import Link from "next/link";
import { Info } from "@/components/icons";
import { Note } from "@/components/common/Note";
import type { FileView } from "@/lib/file-view";
import { projectHref } from "@/lib/project";

/** Side panel of the file when no issue is selected: details, functions and duplications. */
export function FileDetailsPanel({ view }: { view: FileView }) {
  const { slug, analysisParam, project, file, path, fileIssues, issueHref, lineHref, dups, hasSource, lang, functions } = view;

  return (
    <aside className="card panel" aria-label="File details">
      <div className="panel-sec">
        <h3>File</h3>
        <dl className="kv narrow">
          <div>
            <dt>Language</dt>
            <dd>
              {lang} <span className="text-faint">· {file.plugin} plugin</span>
            </dd>
          </div>
          <div>
            <dt>Functions</dt>
            <dd className="tabular">
              {file.measures.functions} functions · {file.measures.classes} classes
            </dd>
          </div>
          <div>
            <dt>Comments</dt>
            <dd className="tabular">{file.measures.commentLines} lines</dd>
          </div>
          <div>
            <dt>Statements</dt>
            <dd className="tabular">{file.measures.statements}</dd>
          </div>
        </dl>
      </div>
      {fileIssues.length > 0 && (
        <div className="panel-sec">
          <h3>Issues</h3>
          <div className="prose mb-2">Select an issue in the code to see its rule, the explanation and the references.</div>
          <Link className="btn sm" href={issueHref(fileIssues[0]!)} scroll={false}>
            Go to the first issue (line {fileIssues[0]!.range.startLine})
          </Link>
        </div>
      )}
      {functions.length > 0 && (
        <div className="panel-sec">
          <h3>Most complex functions</h3>
          <ul className="fnlist">
            {functions.map((fn) => (
              <li key={`${fn.name}:${fn.range.startLine}`}>
                <Link href={lineHref(fn.range.startLine)} scroll={false}>
                  <span className="mono">{fn.name}</span>
                  <span className="tabular text-faint" title="Cyclomatic / cognitive">
                    CC {fn.complexity} · cog {fn.cognitiveComplexity}
                  </span>
                  <span className="tabular" title="Maintainability index">
                    MI {fn.maintainabilityIndex ?? "—"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {dups.length > 0 && (
        <div className="panel-sec">
          <h3>Duplications</h3>
          {dups.map((d) => (
            <div key={`${d.group.id}:${d.startLine}`} className="mb-2 text-xs">
              <div className="text-faint">
                Lines {d.startLine}–{d.endLine} · {d.group.tokens} tokens, also in:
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
          <Note icon={Info}>{project.folder ? "The file is not readable in the project folder." : "Link the project folder from the Project menu to see the code here."}</Note>
        </div>
      )}
    </aside>
  );
}
