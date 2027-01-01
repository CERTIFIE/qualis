import { LocaleFormat, type Translator } from "@qualis/i18n";
import type { UiDictionary } from "./i18n/dictionaries";

/** Numbers, durations and dates as every screen writes them in a language; dates are in UTC. */
export class Format {
  /** What stands for a value that is not there. */
  static readonly NONE = "—";
  private readonly translator: Translator<UiDictionary>;
  private readonly locale: LocaleFormat;

  constructor(translator: Translator<UiDictionary>) {
    this.translator = translator;
    this.locale = new LocaleFormat(translator.language);
  }

  integer(n: number | null | undefined): string {
    return n === null || n === undefined ? Format.NONE : this.locale.number(n);
  }

  decimal(n: number, digits = 1): string {
    return this.locale.decimal(n, digits);
  }

  percent(n: number | null | undefined, digits = 1): string {
    return n === null || n === undefined ? Format.NONE : this.locale.percent(n, digits);
  }

  /** A percentage in two parts: the sign is smaller than its number. */
  percentParts(n: number): { number: string; sign: string } {
    return this.locale.percentParts(n);
  }

  /** A percentage with the decimals it has, as the limits of the quality gate. */
  plainPercent(n: number): string {
    return this.locale.plainPercent(n);
  }

  /** Remediation effort in minutes, as `45min`, `3h` or `50h 7min`. */
  debt(minutes: number | null | undefined): string {
    if (minutes === null || minutes === undefined) {
      return Format.NONE;
    }

    const h = String(Math.floor(minutes / 60));
    const m = String(minutes % 60);

    if (minutes < 60) {
      return this.translator.text("time.minutes", { m });
    }

    return this.translator.text(m === "0" ? "time.hours" : "time.hoursAndMinutes", { h, m });
  }

  date(iso: string): string {
    return this.translator.text("time.utc", { date: this.locale.dateTime(iso) });
  }

  day(iso: string): string {
    return this.locale.day(iso);
  }

  dayAndYear(iso: string): string {
    return this.locale.dayAndYear(iso);
  }

  /** "5 min ago", "3 h ago", "2 days ago". */
  ago(iso: string, now = Date.now()): string {
    const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));

    if (minutes < 1) {
      return this.translator.text("time.now");
    }

    if (minutes < 60) {
      return this.translator.text("time.minutesAgo", { count: minutes });
    }

    if (minutes < 1440) {
      return this.translator.text("time.hoursAgo", { count: Math.round(minutes / 60) });
    }

    return this.translator.text("time.daysAgo", { count: Math.round(minutes / 1440) });
  }

  seconds(ms: number): string {
    return this.translator.text("time.seconds", { s: this.locale.decimal(ms / 1000, 1) });
  }
}
