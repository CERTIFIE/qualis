"use client";

import { Languages } from "@qualis/i18n";
import { useMemo } from "react";
import { I18n } from "@/lib/i18n/i18n";
import { I18nContext } from "@/lib/i18n/i18n-context";
import type { I18nProviderProps } from "./types/i18n-provider-props";

/** Gives the components of the browser the language of the page: only its dictionary goes to the browser. */
export function I18nProvider({ language, dictionary, children }: I18nProviderProps) {
  const i18n = useMemo(
    () => new I18n(Languages.byCode(language) ?? Languages.ENGLISH, dictionary),
    [language, dictionary],
  );

  return <I18nContext.Provider value={i18n}>{children}</I18nContext.Provider>;
}
