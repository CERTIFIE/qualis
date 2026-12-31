import { useContext } from "react";
import type { I18n } from "./i18n";
import { I18nContext } from "./i18n-context";

/** The language of the page. `#i18n` is this file in the browser, and use-i18n.server.tsx in the components of the server. */
export function useI18n(): I18n {
  const i18n = useContext(I18nContext);

  if (!i18n) {
    throw new Error("The UI is shown inside an I18nProvider");
  }

  return i18n;
}
