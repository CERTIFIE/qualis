import type { Locale } from "@/i18n/locales";
import type { ScopedTranslator } from "@/i18n/translator";

// Number, duration and date formatting shared by every screen: en-US digits, dates in the language of the page.

/** The date format of each language: English pages keep the day-month-year order of en-GB. */
const DATE_LOCALE: Record<Locale, string> = { en: "en-GB", it: "it-IT" };

const integer = new Intl.NumberFormat("en-US");
const compactFormat = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

export function fInt(n: number | null | undefined): string {
  return n === null || n === undefined ? "—" : integer.format(n);
}

export function fPct(n: number | null | undefined, digits = 1): string {
  return n === null || n === undefined ? "—" : `${n.toFixed(digits)}%`;
}

export function fCompact(n: number): string {
  return compactFormat.format(n);
}

/** Remediation effort in minutes, as `45min`, `3h` or `50h 7min`. */
export function fDebt(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) {
    return "—";
  }

  if (minutes < 60) {
    return `${minutes}min`;
  }

  const h = Math.floor(minutes / 60);
  const m = minutes % 60;

  return m ? `${h}h ${m}min` : `${h}h`;
}

export function fDate(iso: string, locale: Locale): string {
  return new Date(iso).toLocaleString(DATE_LOCALE[locale], { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";
}

export function fDay(iso: string, locale: Locale): string {
  return new Date(iso).toLocaleDateString(DATE_LOCALE[locale], { day: "numeric", month: "short", timeZone: "UTC" });
}

/** "5 min ago", "3 h ago", "2 days ago". */
export function fAgo(iso: string, t: ScopedTranslator<"format">, now = Date.now()): string {
  const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));

  if (mins < 1) {
    return t("justNow");
  }

  if (mins < 60) {
    return t("minutesAgo", { count: mins });
  }

  if (mins < 1440) {
    return t("hoursAgo", { count: Math.round(mins / 60) });
  }

  const days = Math.round(mins / 1440);

  return t("daysAgo", { count: days });
}

export function fSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`;
}
