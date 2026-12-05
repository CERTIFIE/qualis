// The languages of the UI. Adding one: a folder under messages/, its entry here and its flag in components/locale.

export const LOCALES = ["en", "it"] as const;

export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

/** Cookie that keeps the language chosen in the header. */
export const LOCALE_COOKIE = "QUALIS_LOCALE";

export function isLocale(value: string | undefined | null): value is Locale {
  return LOCALES.includes(value as Locale);
}

/** The chosen language, else the first supported one the browser asks for, else English. */
export function resolveLocale(cookie: string | undefined, acceptLanguage: string | null): Locale {
  if (isLocale(cookie)) {
    return cookie;
  }

  for (const part of (acceptLanguage ?? "").split(",")) {
    const language = (part.split(";")[0] ?? "").trim().slice(0, 2).toLowerCase();

    if (isLocale(language)) {
      return language;
    }
  }

  return DEFAULT_LOCALE;
}
