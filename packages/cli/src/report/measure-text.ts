/** Numbers of the report as the terminal shows them. */
export class MeasureText {
  /** A percentage with one decimal; a dash without a value. */
  static percent(value: number | null | undefined): string {
    return value === null || value === undefined ? "–" : `${value.toFixed(1)}%`;
  }

  /** Minutes of work, in hours from one hour and in days of eight hours from one day. */
  static duration(minutes: number): string {
    if (minutes < 60) {
      return `${Math.round(minutes)}min`;
    }

    const hours = minutes / 60;

    return hours < 8 ? `${hours.toFixed(1)}h` : `${(hours / 8).toFixed(1)}d`;
  }
}
