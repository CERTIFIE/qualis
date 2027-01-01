import type { Language } from "./language.js";

/** Numbers and dates as a language writes them. Dates are in UTC. */
export class LocaleFormat {
  private static readonly PERCENT: Intl.NumberFormatOptions = { style: "unit", unit: "percent" };
  private readonly language: Language;
  private readonly plain: Intl.NumberFormat;

  constructor(language: Language) {
    this.language = language;
    this.plain = new Intl.NumberFormat(language.numbers);
  }

  number(value: number): string {
    return this.plain.format(value);
  }

  /** With exactly `digits` decimals. */
  decimal(value: number, digits: number): string {
    return this.fixed(digits).format(LocaleFormat.rounded(value, digits));
  }

  /** A value that is already a percentage: `72.5%` for 72.5. */
  percent(value: number, digits = 1): string {
    return this.fixed(digits, LocaleFormat.PERCENT).format(LocaleFormat.rounded(value, digits));
  }

  /** The same in two parts, for a sign that is smaller than its number. */
  percentParts(value: number, digits = 1): { number: string; sign: string } {
    const number = this.decimal(value, digits);

    return { number, sign: this.percent(value, digits).replace(number, "") };
  }

  /** A percentage with the decimals it has: `80%`, `82.5%`. */
  plainPercent(value: number): string {
    return new Intl.NumberFormat(this.language.numbers, { ...LocaleFormat.PERCENT, useGrouping: false }).format(value);
  }

  /** `30 Dec 2026, 18:45`. */
  dateTime(iso: string): string {
    return this.date(iso, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  /** `30 Dec`. */
  day(iso: string): string {
    return this.date(iso, { day: "numeric", month: "short" });
  }

  /** `30 Dec 2026`. */
  dayAndYear(iso: string): string {
    return this.date(iso, { day: "numeric", month: "short", year: "numeric" });
  }

  /** Rounded as `toFixed` does, on the value the computer holds. */
  private static rounded(value: number, digits: number): number {
    return Number(value.toFixed(digits));
  }

  private date(iso: string, options: Intl.DateTimeFormatOptions): string {
    return new Intl.DateTimeFormat(this.language.dates, { ...options, timeZone: "UTC" }).format(new Date(iso));
  }

  private fixed(digits: number, options: Intl.NumberFormatOptions = {}): Intl.NumberFormat {
    return new Intl.NumberFormat(this.language.numbers, {
      ...options,
      useGrouping: false,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  }
}
