import { useTranslations } from "next-intl";
import Link from "next/link";
import { fInt } from "@/lib/format";
import { ISSUES_PAGE, type IssuesView } from "@/lib/issues-view";

/** "Show more" link under the list when some filtered issues are not shown. */
export function ShowMore({ view }: { view: IssuesView }) {
  const t = useTranslations("issues");
  const { filtered, shown, href } = view;

  if (filtered.length <= shown) {
    return null;
  }

  return (
    <div className="more">
      <Link className="btn" href={href({ n: String(shown + ISSUES_PAGE) })} scroll={false}>
        {t("showMore", { count: Math.min(ISSUES_PAGE, filtered.length - shown) })}{" "}
        <span className="text-faint">{t("shownOf", { shown: fInt(shown), total: fInt(filtered.length) })}</span>
      </Link>
    </div>
  );
}
