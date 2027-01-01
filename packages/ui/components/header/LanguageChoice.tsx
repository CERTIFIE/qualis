"use client";

import { LanguageSelect } from "@docs/components/LanguageSelect/index.tsx";
import { useI18n } from "#i18n";
import { Looks } from "@/components/shared/lib/looks";
import { useLanguageChoice } from "@/lib/i18n/use-language-choice";

/** Chooses the language of the UI and of its documentation, and keeps it in this browser. */
export function LanguageChoice() {
  const { t, language } = useI18n();
  const choose = useLanguageChoice();

  return (
    <LanguageSelect
      label={t("page.language")}
      current={language.code}
      className={Looks.ICON_BUTTON}
      onChoose={choose}
    />
  );
}
