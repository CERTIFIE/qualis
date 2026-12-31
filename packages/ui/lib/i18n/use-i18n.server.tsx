import { use } from "react";
import { CurrentI18n } from "./current-i18n";
import type { I18n } from "./i18n";

/** The language of the request, for the components of the server that are not async: those await `CurrentI18n.read()`. */
export function useI18n(): I18n {
  return use(CurrentI18n.read());
}
