"use client";

import { useTranslations } from "next-intl";
import type { ImportState } from "./useImportFolder";

/** The path of the folder shown, each parent a link. */
export function FolderCrumbs({ shown, go }: { shown: NonNullable<ImportState["shown"]>; go: (path: string) => void }) {
  const t = useTranslations("dialogs.import");

  return (
    <nav className="crumbs" aria-label={t("folder")}>
      {shown.crumbs.map((c, i) =>
        i === shown.crumbs.length - 1 ? (
          <b key={c.path} className="font-medium text-fg">
            {c.name}
          </b>
        ) : (
          <span key={c.path} className="contents">
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                go(c.path);
              }}
            >
              {c.name}
            </a>
            <span className="sep">/</span>
          </span>
        ),
      )}
    </nav>
  );
}
