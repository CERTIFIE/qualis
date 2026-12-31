"use client";

import { Languages as LanguagesIcon } from "lucide-react";
import type { DocsPage } from "../../../types/docs-data.ts";
import { useDocsHost } from "../../../lib/docs-context.tsx";

/** Says that a page is in English, or translated from an earlier English page, which it links where it has an address. */
export function DocsNotice({ slug, translation }: { slug: string; translation: NonNullable<DocsPage["translation"]> }) {
  const {
    links,
    looks,
    i18n: { t },
  } = useDocsHost();
  const english = translation === "outdated" ? links.inLanguage("en", slug) : null;

  return (
    <div className={`${looks.callout.note} mb-6`} role="note">
      <LanguagesIcon aria-hidden className={looks.calloutIcon} />
      <div className={looks.calloutBody}>
        <p>
          {t(`notice.${translation}`)}{" "}
          {english && (
            <a href={english} hrefLang="en">
              {t("notice.english")}
            </a>
          )}
        </p>
      </div>
    </div>
  );
}
