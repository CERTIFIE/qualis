import type { ReactNode } from "react";
import type { UiDictionary } from "@/lib/i18n/dictionaries";

export interface I18nProviderProps {
  /** The code of the language. */
  language: string;
  dictionary: UiDictionary;
  children: ReactNode;
}
