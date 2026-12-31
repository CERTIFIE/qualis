import { Languages } from "@qualis/i18n";
import { useContext } from "react";
import { Dictionaries } from "../../lib/i18n/dictionaries.ts";
import { I18n } from "../../lib/i18n/i18n.ts";
import { I18nContext } from "../../lib/i18n/i18n-context.tsx";

export const english = new I18n(Languages.ENGLISH, Dictionaries.ENGLISH);

/** `#i18n` in the tests: the language around the component, English without one. */
export const useI18n = (): I18n => useContext(I18nContext) ?? english;
