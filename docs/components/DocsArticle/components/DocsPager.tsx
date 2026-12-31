"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { DocsPage } from "../../../types/docs-data.ts";
import { useDocsHost } from "../../../lib/docs-context.tsx";

/** The links to the previous and the next page of the navigation. */
export function DocsPager({ prev, next }: Pick<DocsPage, "prev" | "next">) {
  const {
    links,
    Link,
    looks,
    i18n: { t },
  } = useDocsHost();

  if (!prev && !next) {
    return null;
  }

  return (
    <nav className={looks.pager} aria-label={t("page.pagination")}>
      {prev ? (
        <Link href={links.page(prev.slug)} className={looks.previous}>
          <span className={looks.pagerLabel}>
            <ChevronLeft aria-hidden />
            {t("page.previous")}
          </span>
          {prev.title}
        </Link>
      ) : (
        <span />
      )}
      {next ? (
        <Link href={links.page(next.slug)} className={looks.next}>
          <span className={looks.pagerLabel}>
            {t("page.next")}
            <ChevronRight aria-hidden />
          </span>
          {next.title}
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
