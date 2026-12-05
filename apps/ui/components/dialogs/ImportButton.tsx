"use client";

import { useTranslations } from "next-intl";
import { Folder } from "@/components/icons";
import { useDialogs } from "./context";

export function ImportButton({ primary }: { primary?: boolean }) {
  const t = useTranslations("dialogs.import");
  const { openImport } = useDialogs();

  return (
    <button type="button" className={`btn${primary ? " primary" : ""}`} onClick={openImport} aria-haspopup="dialog" aria-label={t("eyebrow")}>
      <Folder aria-hidden />
      <span>{t("eyebrow")}</span>
    </button>
  );
}
