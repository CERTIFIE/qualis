import type { NewCodeMeasures, OverallMeasures, Report } from "@qualis/schema";
import { Style } from "../terminal/style.js";
import { MeasureText } from "./measure-text.js";

/** The ratings and measures in the summary of a report: of the whole code, and of the new code. */
export class MeasuresSection {
  /** The lines of the overall code, up to the duplications. */
  static overall(m: OverallMeasures): string[] {
    const { ratings, issues, duplication } = m;
    const debt = `debt ${MeasuresSection.debt(m)}`;
    const duplicated = MeasureText.percent(duplication.duplicatedLinesDensity).padStart(6);
    const blocks = Style.dim(`${duplication.duplicatedBlocks} blocks, ${duplication.duplicatedLines} lines`);

    return [
      Style.bold("Overall code"),
      MeasuresSection.security(m),
      `  Reliability     ${Style.boldRating(ratings.reliability)}  ${issues.bugs} bugs`,
      `  Maintainability ${Style.boldRating(ratings.maintainability)}  ${issues.codeSmells} code smells, ${debt}`,
      MeasuresSection.coverage(m.coverage),
      `  Duplications   ${duplicated}  ${blocks}`,
    ];
  }

  /** The lines of the new code; none when it was not determined. */
  static newCode(n: NewCodeMeasures | null, analysis: Report["analysis"]): string[] {
    if (!n) {
      return [];
    }

    const since = Style.dim(` since ${analysis.newCode?.reference} (${n.lines} changed lines)`);
    const measures = [
      `Security ${Style.boldRating(n.ratings.security)}`,
      `Reliability ${Style.boldRating(n.ratings.reliability)}`,
      `Maintainability ${Style.boldRating(n.ratings.maintainability)}`,
      `Coverage ${MeasureText.percent(n.coverage?.coverage)}`,
      `Duplications ${MeasureText.percent(n.duplicatedLinesDensity)}`,
      `Issues ${n.issues.total}`,
    ];

    return ["", Style.bold("New code") + since, `  ${measures.join("  ")}`];
  }

  private static security({ ratings, issues, uncheckedDependencies }: OverallMeasures): string {
    const notChecked = uncheckedDependencies
      ? Style.yellow(` (${uncheckedDependencies} dependencies not checked: the rating covers what was checked)`)
      : "";
    const hotspots = issues.securityHotspots
      ? Style.dim(`, ${issues.securityHotspots} security hotspots to review`)
      : "";
    const rating = Style.boldRating(ratings.security);

    return `  Security        ${rating}${notChecked}  ${issues.vulnerabilities} vulnerabilities${hotspots}`;
  }

  private static debt(m: OverallMeasures): string {
    return `${MeasureText.duration(m.technicalDebtMinutes)} (${m.debtRatio}%)`;
  }

  private static coverage(coverage: OverallMeasures["coverage"]): string {
    const lines = MeasureText.percent(coverage?.lineCoverage);
    const branches = MeasureText.percent(coverage?.branchCoverage);
    const detail = coverage ? `  lines ${lines}, branches ${branches}` : "  no coverage report";

    return `  Coverage        ${MeasureText.percent(coverage?.coverage)}${Style.dim(detail)}`;
  }
}
