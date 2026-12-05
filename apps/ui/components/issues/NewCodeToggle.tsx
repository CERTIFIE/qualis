import { useTranslations } from "next-intl";
import Link from "next/link";
import { fInt } from "@/lib/format";
import type { IssuesView } from "@/lib/issues-view";

/** "New code only" switch; disabled when the analysis has no new-code reference. */
export function NewCodeToggle({ view }: { view: IssuesView }) {
  const t = useTranslations("issues");

  if (!view.hasNewCode) {
    return (
      <>
        <span className="toggle" role="switch" aria-checked={false} aria-disabled="true">
          <span className="sw" />
          {t("newOnly")}
        </span>
        <div className="mt-1.5 text-xs text-faint">{t("newUnavailable")}</div>
      </>
    );
  }

  return (
    <Link href={view.href({ new: view.filters.onlyNew ? null : "1" })} className="toggle" role="switch" aria-checked={view.filters.onlyNew} scroll={false}>
      <span className="sw" />
      <span>
        {t("newOnly")} <span className="tabular text-faint">({fInt(view.all.filter((i) => i.isNew).length)})</span>
      </span>
    </Link>
  );
}
