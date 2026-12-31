import Link from "next/link";
import { DirMark } from "@/components/shared/DirMark";
import { FileMark } from "@/components/shared/FileMark";
import { ClassNames } from "@/lib/class-names";
import { CodeTree } from "@/lib/code-tree";
import type { CodeView } from "@/lib/code-view";
import type { TreeRow } from "@/types/tree-row";
import { CoverageCell } from "./components/CoverageCell";
import { useI18n } from "#i18n";

/** The colour of a maintainability index: below 20 it is flagged, below 10 more so. */
function flagOf(index: number | null): string | null {
  if (index === null || index >= 20) {
    return null;
  }

  return index < 10 ? "text-danger" : "text-warning";
}

/** A folder or a file, with its measures. */
export function CodeRow({ view, row }: { view: CodeView; row: TreeRow }) {
  const { t, format } = useI18n();
  const { agg, file } = row;

  return (
    <tr>
      <td className="sticky left-0 z-1 bg-bg">
        <Link href={view.rowLink(row)} className="inline-flex min-w-0 items-center gap-2.5">
          {row.dir ? <DirMark /> : <FileMark path={row.path} />}
          <span className="font-mono text-[12.5px] text-fg no-ligatures" title={row.path}>
            {view.nameOf(row)}
          </span>
          {row.dir && <span className="text-[11.5px] text-faint">{t("count.files", { count: agg.files })}</span>}
        </Link>
      </td>
      <td className="text-right tabular-nums">{format.integer(agg.ncloc)}</td>
      <td className="text-right tabular-nums">{format.integer(agg.complexity)}</td>
      <td className="text-right tabular-nums">{format.integer(agg.cognitive)}</td>
      <td className={ClassNames.join("text-right tabular-nums", flagOf(agg.minMaintainability))}>
        {agg.minMaintainability ?? "—"}
      </td>
      <td className="text-right">
        <CoverageCell
          pct={CodeTree.coverage(agg)}
          notInReports={!row.dir && agg.notInReports > 0}
          excluded={file !== undefined && !file.coverage}
        />
      </td>
      <td className="text-right tabular-nums">
        {agg.duplicatedLines ? format.integer(agg.duplicatedLines) : <span className="text-faint">0</span>}
      </td>
      <td className="text-right tabular-nums">
        {agg.issues ? <b>{format.integer(agg.issues)}</b> : <span className="text-faint">0</span>}
      </td>
      <td className="text-right tabular-nums">{format.debt(agg.debt)}</td>
    </tr>
  );
}
