import { useTranslations } from "next-intl";
import Link from "next/link";
import { X } from "@/components/icons";
import type { IssuesView } from "@/lib/issues-view";
import { projectHref } from "@/lib/project";

/** The active filters as chips; each chip removes its filter. */
export function FilterChips({ view }: { view: IssuesView }) {
  const t = useTranslations("issues");
  const { chips, slug, analysisParam, current } = view;

  if (chips.length === 0) {
    return null;
  }

  return (
    <div className="mb-3 flex flex-wrap items-center gap-1.5">
      {chips.map((c) => (
        <Link key={c.href + c.label} href={c.href} className="fchip" scroll={false}>
          {c.label} <X aria-hidden strokeWidth={1.75} />
        </Link>
      ))}
      <Link className="link text-xs" href={projectHref(slug, "issues", { a: analysisParam, sort: current.sort })}>
        {t("clearAll")}
      </Link>
    </div>
  );
}
