import Link from "next/link";
import { Suspense } from "react";
import { useTranslations } from "next-intl";
import { Search } from "@/components/icons";
import { ParamInput } from "@/components/common/ParamInput";
import type { CodeView } from "@/lib/code-view";

/** Head of the code table: the folder as breadcrumbs, the file filter and the tree or file-list switch. */
export function CodeToolbar({ view, projectName }: { view: CodeView; projectName: string }) {
  const t = useTranslations("code");
  const { href, segs } = view;

  return (
    <div className="card-hd">
      <div className="crumbs text-[13px]">
        <Link href={href({ dir: null })}>{projectName}</Link>
        {segs.map((s, k) => (
          <span key={k} className="contents">
            <span className="sep">/</span>
            {k === segs.length - 1 ? <b className="font-normal text-fg">{s}</b> : <Link href={href({ dir: segs.slice(0, k + 1).join("/") })}>{s}</Link>}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {view.view === "files" && (
          <div className="search block max-w-[220px]">
            <Search aria-hidden strokeWidth={1.75} />
            <Suspense>
              <ParamInput name="q" placeholder={t("filter")} />
            </Suspense>
          </div>
        )}
        <div className="seg" role="group" aria-label={t("viewLabel")}>
          <Link href={href({ view: null, q: null })} aria-current={view.view === "tree" ? "true" : undefined}>
            {t("tree")}
          </Link>
          <Link href={href({ view: "files" })} aria-current={view.view === "files" ? "true" : undefined}>
            {t("allFiles")}
          </Link>
        </div>
      </div>
    </div>
  );
}
