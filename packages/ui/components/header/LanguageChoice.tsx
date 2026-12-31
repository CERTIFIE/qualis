"use client";

import { LanguageSelect } from "@docs/components/LanguageSelect/index.tsx";
import { useRouter } from "next/navigation";
import { useI18n } from "#i18n";
import { Looks } from "@/components/shared/lib/looks";
import { LanguageCookie } from "@/lib/i18n/language-cookie";

/** Chooses the language of the UI and of its documentation, and keeps it in this browser. */
export function LanguageChoice() {
  const { t, language } = useI18n();
  const router = useRouter();

  return (
    <LanguageSelect
      label={t("page.language")}
      current={language.code}
      className={Looks.ICON_BUTTON}
      onChoose={(code) => {
        LanguageCookie.write(code);
        router.refresh();
      }}
    />
  );
}
