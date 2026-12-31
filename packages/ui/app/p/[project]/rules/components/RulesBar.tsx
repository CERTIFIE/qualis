import Link from "next/link";
import { Count } from "@/components/shared/Count";
import { Segmented } from "@/components/shared/Segmented";
import { SearchField } from "@/components/shared/SearchField";
import { Looks } from "@/components/shared/lib/looks";
import { SwitchTrack } from "@/components/shared/SwitchTrack";
import type { RulesView } from "@/lib/rules-view";
import { Vocabulary } from "@/lib/vocabulary";
import { useI18n } from "#i18n";

/** The filters of the rules and their search. */
export function RulesBar({ view }: { view: RulesView }) {
  const { t } = useI18n();
  const { plugin, type, onlyWithIssues } = view;

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
        <Segmented label={t("term.plugin")}>
          <Link className={Looks.SEGMENT} href={view.self({ plugin: null })} aria-current={plugin ? undefined : "true"}>
            {t("rules.allPlugins")}
          </Link>
          {view.plugins.map(({ id, rules }) => (
            <Link
              className={Looks.SEGMENT}
              key={id}
              href={view.self({ plugin: id })}
              aria-current={plugin === id ? "true" : undefined}
            >
              {id} <Count>{rules}</Count>
            </Link>
          ))}
        </Segmented>
        <Segmented label={t("term.type")}>
          <Link className={Looks.SEGMENT} href={view.self({ type: null })} aria-current={type ? undefined : "true"}>
            {t("rules.allTypes")}
          </Link>
          {Vocabulary.ISSUE_TYPES.map((value) => (
            <Link
              className={Looks.SEGMENT}
              key={value}
              href={view.self({ type: value })}
              aria-current={type === value ? "true" : undefined}
            >
              {t(`type.${value}.badge`)}
            </Link>
          ))}
        </Segmented>
        <Link
          href={view.self({ with: onlyWithIssues ? null : "1" })}
          className={Looks.TOGGLE}
          role="switch"
          aria-checked={onlyWithIssues}
        >
          <SwitchTrack />
          {t("rules.withIssues")}
        </Link>
      </div>
      <SearchField placeholder={t("search.rules")} className="min-w-0 max-w-[260px]" />
    </div>
  );
}
