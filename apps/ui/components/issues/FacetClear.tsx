import { useTranslations } from "next-intl";
import Link from "next/link";
import type { FacetKey } from "@/lib/derive";
import type { IssuesView } from "@/lib/issues-view";

/** "Clear" link of a filter, shown when the filter has a value. */
export function FacetClear({ view, facet }: { view: IssuesView; facet: FacetKey }) {
  const t = useTranslations("issues");

  if (!view.filters[facet].length) {
    return null;
  }

  return (
    <Link href={view.href({ [facet]: null })} scroll={false}>
      {t("clear")}
    </Link>
  );
}
