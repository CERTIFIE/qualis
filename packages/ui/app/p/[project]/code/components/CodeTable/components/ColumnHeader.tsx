import Link from "next/link";
import { ArrowDown, ArrowUp } from "@/lib/icons";
import type { CodeColumn } from "@/types/code-column";
import type { CodeView } from "@/lib/code-view";
import { useI18n } from "#i18n";

/** The head of a column, which sorts by it. */
export function ColumnHeader({ view, column }: { view: CodeView; column: CodeColumn }) {
  const { t } = useI18n();
  const isName = column.sort === "name";
  const isSorted = column === view.column;
  const order = view.isAscending ? "ascending" : "descending";
  const Arrow = view.isAscending ? ArrowUp : ArrowDown;

  return (
    <th className={isName ? "sticky left-0 z-1" : "text-right"} aria-sort={isSorted ? order : undefined}>
      <Link
        href={view.sortLink(column)}
        className="inline-flex items-center gap-[3px] hover:text-fg [[aria-sort]>&]:text-fg"
        scroll={false}
      >
        {isName && view.mode === "files" ? t("code.column.file") : t(`code.column.${column.sort}`)}
        {isSorted && <Arrow aria-hidden className="size-3" />}
      </Link>
    </th>
  );
}
