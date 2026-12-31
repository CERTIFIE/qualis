import Link from "next/link";
import { Looks } from "@/components/shared/lib/looks";
import type { FacetProps } from "./types/facet-props";
import { useI18n } from "#i18n";

/** A group of values to filter by, with the way to clear it. */
export function Facet({ view, facet, title, children }: FacetProps) {
  const { t } = useI18n();

  return (
    <div className="border-b border-line py-3.5 first:pt-0 last:border-b-0">
      <h3 className={`${Looks.LABEL} mb-2 flex justify-between text-[11px] font-normal text-faint`}>
        {title}{" "}
        {view.filters[facet].length > 0 && (
          <Link
            href={view.self({ [facet]: null })}
            className="tracking-normal text-fg normal-case underline decoration-line-strong underline-offset-[3px]"
            scroll={false}
          >
            {t("action.clear")}
          </Link>
        )}
      </h3>
      {children}
    </div>
  );
}
