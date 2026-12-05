"use client";

import { useTranslations } from "next-intl";
import { FileUpload } from "@/components/icons";
import { useDialogs } from "@/components/dialogs/context";

export function ReadButton({ primary }: { primary?: boolean }) {
  const t = useTranslations("dialogs.read");
  const { openRead } = useDialogs();

  return (
    <button type="button" className={`btn${primary ? " primary" : ""}`} onClick={openRead} aria-haspopup="dialog" aria-label={t("eyebrow")}>
      <FileUpload aria-hidden />
      <span>{t("eyebrow")}</span>
    </button>
  );
}
