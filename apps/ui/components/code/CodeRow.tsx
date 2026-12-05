import Link from "next/link";
import { useTranslations } from "next-intl";
import { DirMark } from "@/components/common/DirMark";
import { FileMark } from "@/components/common/FileMark";
import { aggregateCoverage, lineCoverage, type TreeRow } from "@/lib/derive";
import type { CodeView } from "@/lib/code-view";
import { fDebt, fInt } from "@/lib/format";
import { projectHref } from "@/lib/project";
import { CoverageCell } from "./CoverageCell";

/** A folder or file of the code table with its measures. */
export function CodeRow({ row: r, view }: { row: TreeRow; view: CodeView }) {
  const t = useTranslations("code");
  const target = r.dir ? view.href({ dir: r.path }) : projectHref(view.slug, "file", { a: view.analysisParam, path: r.path });
  const mi = r.agg.minMaintainability;

  return (
    <tr>
      <td className="sticky-col">
        <Link href={target} className="tree-name">
          {r.dir ? <DirMark /> : <FileMark path={r.path} />}
          <span className="mono" title={r.path}>
            {view.name(r.name)}
          </span>
          {r.dir && <span className="text-[11.5px] text-faint">{t("files", { count: r.agg.files })}</span>}
        </Link>
      </td>
      <td className="num tabular">{fInt(r.agg.ncloc)}</td>
      <td className="num tabular">{fInt(r.agg.complexity)}</td>
      <td className="num tabular">{fInt(r.agg.cognitive)}</td>
      <td className="num tabular" style={mi !== null && mi < 20 ? { color: mi < 10 ? "var(--danger)" : "var(--warning)" } : undefined}>
        {mi ?? "—"}
      </td>
      <td className="num">
        {r.file ? <CoverageCell pct={lineCoverage(r.file)} notInReports={!!r.file.coverage?.notInReports} excluded={!r.file.coverage} /> : <CoverageCell pct={aggregateCoverage(r.agg)} />}
      </td>
      <td className="num tabular">{r.agg.duplicatedLines ? fInt(r.agg.duplicatedLines) : <span className="text-faint">0</span>}</td>
      <td className="num tabular">{r.agg.issues ? <b>{fInt(r.agg.issues)}</b> : <span className="text-faint">0</span>}</td>
      <td className="num tabular">{fDebt(r.agg.debt)}</td>
    </tr>
  );
}
