import type { Report } from "@qualis/schema";

/** One end of the range: the size it starts from, and what the model makes of it. */
type Effort = { size: number; personMonths: number; days: number; cost: number };

/**
 * What writing the software again would take, by COCOMO II.2000 (Post-Architecture model) with every factor at its
 * nominal rating. The model counts logical statements, declarations included. Qualis counts executable statements,
 * which are fewer, and lines of code, which are more: the two give the ends of the range.
 */
export class RebuildCost {
  static readonly DEFAULT_DAY_RATE = 500;
  /** The constants of the model definition manual: `A`, `B` and the nominal scale factors. */
  static readonly A = 2.94;
  static readonly B = 0.91;
  static readonly SCALE_FACTORS = { PREC: 3.72, FLEX: 3.04, RESL: 4.24, TEAM: 3.29, PMAT: 4.68 };
  /** The 152 hours of a person-month of the model, in days of 8 hours. */
  static readonly DAYS_PER_MONTH = 19;

  static readonly EXPONENT =
    RebuildCost.B + 0.01 * Object.values(RebuildCost.SCALE_FACTORS).reduce((sum, factor) => sum + factor, 0);

  /** The range for a report; null when it has no code. Test code is not in these measures. */
  static of(report: Report, dayRate: number): { low: Effort; high: Effort } | null {
    const { statements, ncloc } = report.measures.overall;

    if (ncloc === 0) {
      return null;
    }

    // A plugin that counts no statement leaves only the lines to start from.
    const sizes = [statements || ncloc, ncloc];

    return {
      low: RebuildCost.effort(Math.min(...sizes), dayRate),
      high: RebuildCost.effort(Math.max(...sizes), dayRate),
    };
  }

  private static effort(size: number, dayRate: number): Effort {
    const personMonths = RebuildCost.A * (size / 1000) ** RebuildCost.EXPONENT;
    const days = Math.max(1, Math.round(personMonths * RebuildCost.DAYS_PER_MONTH));

    return { size, personMonths, days, cost: Math.round(days * dayRate) };
  }
}
