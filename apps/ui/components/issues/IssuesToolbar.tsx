import { useTranslations } from "next-intl";
import Link from "next/link";
import { Suspense } from "react";
import { Search } from "@/components/icons";
import { DrawerToggle } from "@/components/common/DrawerToggle";
import { ParamInput } from "@/components/common/ParamInput";
import { fDebt, fInt } from "@/lib/format";
import { type IssuesView } from "@/lib/issues-view";

/** Bar above the list: count, effort, message search and sort. */
export function IssuesToolbar({ view }: { view: IssuesView }) {
  const t = useTranslations("issues");
  const { chips, filtered, effort, sort, href } = view;

  return (
    <div className="list-bar">
      <div className="flex flex-wrap items-center gap-2.5">
        <Suspense>
          <DrawerToggle count={chips.length} />
        </Suspense>
        <div>
          <b className="tabular text-base font-medium">{fInt(filtered.length)}</b> <span className="text-faint">{t("toolbarCount", { effort: fDebt(effort) })}</span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="search block max-w-[240px]">
          <Search aria-hidden strokeWidth={1.75} />
          <Suspense>
            <ParamInput name="q" placeholder={t("searchMessages")} />
          </Suspense>
        </div>
        <div className="seg" role="group" aria-label={t("sort.label")}>
          {(["file", "severity", "effort"] as const).map((k) => (
            <Link key={k} href={href({ sort: k === "file" ? null : k })} aria-current={sort === k ? "true" : undefined} scroll={false}>
              {t(`sort.${k}`)}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
