import type { OverallMeasures } from "@qualis/schema";
import { SafeText } from "../terminal/safe-text.js";
import { Style } from "../terminal/style.js";

/** The complexity in the summary of a report, with the most complex functions. */
export class ComplexitySection {
  private static readonly MAX_FUNCTIONS = 5;

  static lines(m: OverallMeasures): string[] {
    const fs = m.functionStats;
    const { low, moderate, high, veryHigh } = fs.complexityDistribution;
    const levels = Style.dim(`low ${low} · moderate ${moderate} · high ${high} · very high ${veryHigh}`);
    const lines = [
      "",
      Style.bold("Complexity"),
      `  Cyclomatic      ${m.complexity} total, ${fs.averageComplexity} avg/function, max ${fs.maxComplexity}`,
      `  Cognitive       ${m.cognitiveComplexity} total, ${fs.averageCognitiveComplexity} avg/function, max ${fs.maxCognitiveComplexity}`,
      `  Functions       ${fs.count}  ${levels}`,
    ];

    if (fs.averageMaintainabilityIndex !== null) {
      lines.push(`  Maint. index    ${fs.averageMaintainabilityIndex} avg, min ${fs.minMaintainabilityIndex}`);
    }

    if (m.hotspots.complexity.length > 0) {
      lines.push(Style.dim("  Most complex functions:"));
    }

    for (const h of m.hotspots.complexity.slice(0, ComplexitySection.MAX_FUNCTIONS)) {
      const where = `${SafeText.line(h.path)}:${h.startLine}`;

      lines.push(Style.dim(`    ${String(h.value).padStart(3)}  ${SafeText.line(h.name)}  ${where}`));
    }

    return lines;
  }
}
