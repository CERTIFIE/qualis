"use client";

import { useTranslations } from "next-intl";
import { FileUpload } from "@/components/icons";

/** The dialog while the file is checked or saved. */
export function ReadProgress({ saving, fileName }: { saving: boolean; fileName: string | undefined }) {
  const t = useTranslations("dialogs.read");

  return (
    <div className="empty">
      <div className="empty-ic">
        <FileUpload aria-hidden />
      </div>
      <b className="t">{saving ? t("saving") : t("validating", { name: fileName ?? "report.json" })}</b>
      <p>{saving ? t("storing") : t("checking")}</p>
    </div>
  );
}
