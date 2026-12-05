"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useMenu } from "@/components/menu";
import { LOCALE_COOKIE, LOCALES, type Locale } from "@/i18n/locales";
import { FlagIcon } from "./FlagIcon";

const ONE_YEAR = 60 * 60 * 24 * 365;

/** Round button with the flag of the current language; it opens the list of languages, each with its flag and name. */
export function LocaleSwitch() {
  const t = useTranslations("locale");
  const current = useLocale();
  const router = useRouter();
  const { open, setOpen, wrap, button, run } = useMenu();

  const choose = (locale: Locale) => {
    document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
    router.refresh();
  };

  return (
    <div className="menu-wrap" ref={wrap}>
      <button
        ref={button}
        type="button"
        className="flex size-8 items-center justify-center overflow-hidden rounded-full border border-line-strong bg-bg p-0 hover:border-faint"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("choose", { language: t(`name.${current}`) })}
        title={t(`name.${current}`)}
        onClick={() => setOpen((v) => !v)}
      >
        <FlagIcon locale={current} className="size-full" />
      </button>
      {open && (
        <div className="menu min-w-[180px]" role="menu" aria-label={t("label")}>
          {LOCALES.map((locale) => (
            <button key={locale} type="button" role="menuitemradio" aria-checked={locale === current} onClick={run(() => choose(locale))}>
              <FlagIcon locale={locale} className="h-3.5 w-5 shrink-0 rounded-[2px] border border-line" />
              <span className={locale === current ? "font-semibold" : undefined}>{t(`name.${locale}`)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
