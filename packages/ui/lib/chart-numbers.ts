import type { I18n } from "./i18n/i18n";

/** What the values of a chart are. */
export type ChartFormat = "int" | "pct" | "debt" | "count";

/** Writes the values of the charts. */
export class ChartNumbers {
  private readonly i18n: I18n;

  constructor(i18n: I18n) {
    this.i18n = i18n;
  }

  write(kind: ChartFormat, value: number): string {
    const { t, format } = this.i18n;

    switch (kind) {
      case "pct":
        return format.percent(value);
      case "debt":
        return format.debt(value);
      case "count":
        return t("count.analyses", { count: value });
      default:
        return format.integer(value);
    }
  }
}
