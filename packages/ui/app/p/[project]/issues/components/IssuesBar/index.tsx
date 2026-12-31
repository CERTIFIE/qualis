import { SearchField } from "@/components/shared/SearchField";
import { SegmentedLinks } from "@/components/shared/SegmentedLinks";
import type { IssuesBarProps } from "./types/issues-bar-props";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

/** How many issues there are, the search of their messages and their order. */
export function IssuesBar({ view, toggle }: IssuesBarProps) {
  const { t, format } = useI18n();
  const { issues } = view;
  const sorts = { file: t("issues.byFile"), severity: t("term.severity"), effort: t("term.effort") };
  const effort = issues.reduce((sum, i) => sum + i.effortMinutes, 0);

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2.5">
        {toggle}
        <div>
          <Rich
            message="issues.total"
            params={{ count: issues.length, effort: format.debt(effort) }}
            tags={{
              n: (text) => <b className="tabular-nums text-base font-medium">{text}</b>,
              rest: (text) => <span className="text-faint">{text}</span>,
            }}
          />
        </div>
      </div>
      <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
        <SearchField placeholder={t("search.messages")} className="max-w-[240px]" />
        <SegmentedLinks
          label={t("issues.sort")}
          options={sorts}
          current={view.sort}
          hrefOf={(sort) => view.self({ sort: sort === "file" ? null : sort })}
        />
      </div>
    </div>
  );
}
