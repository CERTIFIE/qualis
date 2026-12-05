"use client";

import { useTranslations } from "next-intl";
import { rich } from "@/i18n/rich";
import type { UploadPreview } from "@/lib/store";
import { Banner } from "../Banner";

type ValidPreview = Exclude<UploadPreview, { status: "invalid" }>;

/** What saving the report does: nothing (already there), add an analysis, or create a project. */
export function ReadOutcome({ preview }: { preview: ValidPreview }) {
  const t = useTranslations("dialogs.read");

  if (preview.status === "duplicate") {
    return <Banner>{t.rich("duplicate", { name: preview.name, ...rich })}</Banner>;
  }

  const adds = preview.status === "adds";

  return (
    <div className="outcome">
      <span className="badge b-new">{adds ? t("addsBadge") : t("newBadge")}</span>
      <div>
        <b>{adds ? t("addsTitle", { name: preview.name }) : t("createsTitle", { name: preview.name })}</b>
        <p>{adds ? t.rich("adds", { count: preview.analyses, ...rich }) : t.rich("creates", { key: preview.key, ...rich })}</p>
      </div>
    </div>
  );
}
