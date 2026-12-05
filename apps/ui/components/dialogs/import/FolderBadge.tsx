"use client";

import { useTranslations } from "next-intl";
import { Check, Folders } from "@/components/icons";
import type { BrowseEntry } from "../read-types";

/** What a sub-folder holds: a solution, an imported project, projects further down or a .qualis folder. */
export function FolderBadge({ entry }: { entry: BrowseEntry }) {
  const t = useTranslations("dialogs.import.badge");

  if (entry.solution) {
    return (
      <span className="badge b-new">
        <Folders aria-hidden />
        {t("solution")}
      </span>
    );
  }

  if (entry.imported) {
    return <span className="badge b-new">{t("imported")}</span>;
  }

  if (!entry.qualis && entry.inner > 0) {
    return <span className="badge">{t("inside", { count: entry.inner })}</span>;
  }

  if (!entry.qualis) {
    return null;
  }

  if (!entry.qualis.analyses) {
    return <span className="badge">{t("empty")}</span>;
  }

  return (
    <span className="badge b-ok">
      <Check aria-hidden />
      {t("analyses", { count: entry.qualis.analyses })}
    </span>
  );
}
