import type { Issue, IssueCounts, Rating, Ratings, Severity } from "@qualis/schema";
import { MeasureMath } from "./measure-math.js";

/** The options of the maintainability rating. */
export type RatingOptions = {
  developmentCostMinutesPerLine: number;
  maintainabilityThresholds: [number, number, number, number];
};

/** The counts of the issues and the ratings they give: reliability, security and maintainability. */
export class IssueRatings {
  private static readonly SEVERITY_RATING: Readonly<Record<Severity, Rating>> = {
    blocker: "E",
    critical: "D",
    major: "C",
    minor: "B",
    info: "A",
  };

  private static readonly COUNTED_TYPES: Readonly<Record<string, keyof IssueCounts>> = {
    bug: "bugs",
    vulnerability: "vulnerabilities",
    "security-hotspot": "securityHotspots",
  };

  static count(issues: Issue[]): IssueCounts {
    const counts: IssueCounts = {
      total: issues.length,
      blocker: 0,
      critical: 0,
      major: 0,
      minor: 0,
      info: 0,
      bugs: 0,
      vulnerabilities: 0,
      securityHotspots: 0,
      codeSmells: 0,
    };

    for (const issue of issues) {
      counts[issue.severity]++;
      counts[IssueRatings.COUNTED_TYPES[issue.type] ?? "codeSmells"]++;
    }

    return counts;
  }

  /** Rating driven by the worst severity among issues (A when there are none). Hotspots are not passed in. */
  static severityRating(issues: Issue[]): Rating {
    let worst: Rating = "A";

    for (const issue of issues) {
      const r = IssueRatings.SEVERITY_RATING[issue.severity];

      if (r > worst) {
        worst = r;
      }
    }

    return worst;
  }

  /** Debt ratio in percent: remediation cost over the estimated development cost. */
  static debtRatio(debtMinutes: number, ncloc: number, costPerLine: number): number {
    if (ncloc === 0) {
      return 0;
    }

    return MeasureMath.round((debtMinutes / (ncloc * costPerLine)) * 100, 2);
  }

  static maintainabilityRating(ratio: number, thresholds: [number, number, number, number]): Rating {
    const ratings: Rating[] = ["A", "B", "C", "D"];
    const index = thresholds.findIndex((t) => ratio <= t);

    return index === -1 ? "E" : (ratings[index] ?? "E");
  }

  static ratings(
    issues: Issue[],
    ncloc: number,
    options: RatingOptions,
  ): { ratings: Ratings; technicalDebtMinutes: number; debtRatio: number } {
    const debt = IssueRatings.technicalDebt(issues);
    const ratio = IssueRatings.debtRatio(debt, ncloc, options.developmentCostMinutesPerLine);

    return {
      ratings: {
        reliability: IssueRatings.severityRating(issues.filter((i) => i.type === "bug")),
        security: IssueRatings.severityRating(issues.filter((i) => i.type === "vulnerability")),
        maintainability: IssueRatings.maintainabilityRating(ratio, options.maintainabilityThresholds),
      },
      technicalDebtMinutes: debt,
      debtRatio: ratio,
    };
  }

  /** Technical debt: remediation effort of maintainability issues, in minutes. */
  private static technicalDebt(issues: Issue[]): number {
    return issues.filter((i) => i.type === "code-smell").reduce((s, i) => s + i.effortMinutes, 0);
  }
}
