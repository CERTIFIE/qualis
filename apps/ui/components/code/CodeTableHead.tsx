import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp } from "@/components/icons";
import { CODE_COLUMNS, type CodeView } from "@/lib/code-view";

/** The column headers of the code table; each sorts the table, a second click reverses the order. */
export function CodeTableHead({ view }: { view: CodeView }) {
  const t = useTranslations("code.columns");
  const { sortKey, ascending, flipped, href } = view;
  const Arrow = ascending ? ArrowUp : ArrowDown;

  return (
    <thead>
      <tr>
        {CODE_COLUMNS.map(([key, cls]) => {
          const active = key === sortKey;

          return (
            <th key={key} className={`${cls}${key === "name" ? " sticky-col" : ""}`} aria-sort={active ? (ascending ? "ascending" : "descending") : undefined}>
              <Link href={href({ sort: key, flip: active && !flipped ? "1" : null })} scroll={false}>
                {key === "name" && view.view === "files" ? t("file") : t(key)}
                {active && <Arrow aria-hidden className="size-3" />}
              </Link>
            </th>
          );
        })}
      </tr>
    </thead>
  );
}
