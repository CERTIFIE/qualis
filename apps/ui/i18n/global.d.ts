import type { Locale } from "./locales";
import type { Messages } from "./messages";

// Message keys and languages are checked by the compiler: t("a.missing.key") does not build.
declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: Messages;
  }
}
