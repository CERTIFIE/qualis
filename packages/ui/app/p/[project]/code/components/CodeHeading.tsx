import Link from "next/link";
import { CardLooks } from "@/components/shared/lib/card-looks";
import { Segmented } from "@/components/shared/Segmented";
import { Looks } from "@/components/shared/lib/looks";
import { SearchField } from "@/components/shared/SearchField";
import type { CodeView } from "@/lib/code-view";
import { useI18n } from "#i18n";

/** The folder shown, and the choice between the tree and the list of files. */
export function CodeHeading({ view }: { view: CodeView }) {
  const { t } = useI18n();
  const isList = view.mode === "files";

  return (
    <div className={CardLooks.HEADER}>
      <div className="flex flex-wrap items-center gap-0.5 font-mono text-[13px] text-faint [&_a:hover]:text-fg [&_a:hover]:underline">
        <Link href={view.self({ dir: null })}>{view.projectName}</Link>
        {view.folders.map(({ name, path }) => (
          <span key={path} className="contents">
            <span className="mx-[3px] text-line-strong">/</span>
            {path === view.dir ? (
              <b className="font-normal text-fg">{name}</b>
            ) : (
              <Link href={view.self({ dir: path })}>{name}</Link>
            )}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {isList && <SearchField placeholder={t("code.filter")} className="max-w-[220px]" />}
        <Segmented label={t("code.view")}>
          <Link
            className={Looks.SEGMENT}
            href={view.self({ view: null, q: null })}
            aria-current={isList ? undefined : "true"}
          >
            {t("code.tree")}
          </Link>
          <Link
            className={Looks.SEGMENT}
            href={view.self({ view: "files" })}
            aria-current={isList ? "true" : undefined}
          >
            {t("code.allFiles")}
          </Link>
        </Segmented>
      </div>
    </div>
  );
}
