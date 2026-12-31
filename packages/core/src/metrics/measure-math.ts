/** Arithmetic of the measures of the report. */
export class MeasureMath {
  /** Rounds to `digits` decimals (1 by default). */
  static round(value: number, digits = 1): number {
    const f = 10 ** digits;

    return Math.round(value * f) / f;
  }
}
