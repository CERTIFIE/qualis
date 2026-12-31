import type {
  ComplexityDistribution,
  FunctionMetrics,
  FunctionRef,
  FunctionReport,
  FunctionStatistics,
  HalsteadCounts,
  HalsteadMeasures,
  MaintainabilityDistribution,
} from "@qualis/schema";
import { Strings } from "../strings.js";
import { MeasureMath } from "./measure-math.js";

/** A function of the report and the file it is in. */
export type LocatedFunction = { path: string; fn: FunctionReport };

/** The measures of functions: Halstead, maintainability index, complexity bands, statistics and hotspots. */
export class FunctionMeasures {
  /**
   * Derived Halstead measures (Halstead, Elements of Software Science, 1977;
   * delivered-bug estimate as documented by IBM: B = E^(2/3) / 3000).
   */
  static halstead(c: HalsteadCounts): HalsteadMeasures {
    const vocabulary = c.distinctOperators + c.distinctOperands;
    const length = c.totalOperators + c.totalOperands;
    const volume = vocabulary > 1 ? length * Math.log2(vocabulary) : 0;
    const difficulty = c.distinctOperands > 0 ? (c.distinctOperators / 2) * (c.totalOperands / c.distinctOperands) : 0;
    const effort = difficulty * volume;

    return {
      ...c,
      vocabulary,
      length,
      volume: MeasureMath.round(volume, 2),
      difficulty: MeasureMath.round(difficulty, 2),
      effort: MeasureMath.round(effort, 2),
      timeSeconds: MeasureMath.round(effort / 18, 2),
      deliveredBugs: MeasureMath.round(Math.pow(effort, 2 / 3) / 3000, 4),
    };
  }

  /**
   * Maintainability index, Microsoft Visual Studio variant:
   * max(0, (171 − 5.2·ln(V) − 0.23·CC − 16.2·ln(LOC)) × 100 / 171).
   */
  static maintainabilityIndex(volume: number, complexity: number, loc: number): number {
    const raw = 171 - 5.2 * Math.log(Math.max(volume, 1)) - 0.23 * complexity - 16.2 * Math.log(Math.max(loc, 1));

    return Math.min(100, Math.max(0, Math.round((raw * 100) / 171)));
  }

  /** A function as the report shows it: its Halstead measures and maintainability index derived. */
  static report(fn: FunctionMetrics): FunctionReport {
    const { halstead, ...rest } = fn;
    const derived = halstead ? FunctionMeasures.halstead(halstead) : null;

    return {
      ...rest,
      halstead: derived,
      maintainabilityIndex: derived
        ? FunctionMeasures.maintainabilityIndex(derived.volume, fn.complexity, fn.ncloc)
        : null,
    };
  }

  /** Cyclomatic complexity bands (SEI, C4 Software Technology Reference Guide, 1997). */
  static complexityBand(complexity: number): keyof ComplexityDistribution {
    if (complexity <= 10) {
      return "low";
    }

    if (complexity <= 20) {
      return "moderate";
    }

    return complexity <= 50 ? "high" : "veryHigh";
  }

  /** Maintainability index bands used by Visual Studio. */
  static maintainabilityBand(index: number): keyof MaintainabilityDistribution {
    if (index >= 20) {
      return "high";
    }

    return index >= 10 ? "moderate" : "low";
  }

  static statistics(functions: FunctionReport[]): FunctionStatistics {
    const count = functions.length;
    const avg = (pick: (f: FunctionReport) => number) =>
      count === 0 ? 0 : MeasureMath.round(functions.reduce((s, f) => s + pick(f), 0) / count, 2);
    const max = (pick: (f: FunctionReport) => number) => functions.reduce((m, f) => Math.max(m, pick(f)), 0);
    const complexityDistribution: ComplexityDistribution = { low: 0, moderate: 0, high: 0, veryHigh: 0 };

    for (const f of functions) {
      complexityDistribution[FunctionMeasures.complexityBand(f.complexity)]++;
    }

    const indexes = functions.flatMap((f) => (f.maintainabilityIndex === null ? [] : [f.maintainabilityIndex]));

    return {
      count,
      averageComplexity: avg((f) => f.complexity),
      maxComplexity: max((f) => f.complexity),
      averageCognitiveComplexity: avg((f) => f.cognitiveComplexity),
      maxCognitiveComplexity: max((f) => f.cognitiveComplexity),
      averageNcloc: avg((f) => f.ncloc),
      averageParameters: avg((f) => f.parameters),
      maxNestingDepth: max((f) => f.maxNestingDepth),
      complexityDistribution,
      averageMaintainabilityIndex:
        indexes.length === 0 ? null : MeasureMath.round(indexes.reduce((s, i) => s + i, 0) / indexes.length),
      minMaintainabilityIndex: indexes.length === 0 ? null : indexes.reduce((m, i) => Math.min(m, i), 100),
      maintainabilityDistribution: FunctionMeasures.maintainabilityDistribution(indexes),
    };
  }

  /** Top `limit` functions by a measure. */
  static hotspots(
    functions: LocatedFunction[],
    pick: (f: FunctionReport) => number | null,
    order: "desc" | "asc",
    limit = 10,
  ): FunctionRef[] {
    return functions
      .map(({ path, fn }) => ({ path, name: fn.name, startLine: fn.range.startLine, value: pick(fn) }))
      .filter((f): f is FunctionRef => f.value !== null)
      .sort(
        (a, b) =>
          (order === "desc" ? b.value - a.value : a.value - b.value) ||
          Strings.compare(a.path, b.path) ||
          a.startLine - b.startLine,
      )
      .slice(0, limit);
  }

  /** The functions per maintainability band; null when no function has an index. */
  private static maintainabilityDistribution(indexes: number[]): MaintainabilityDistribution | null {
    if (indexes.length === 0) {
      return null;
    }

    const distribution: MaintainabilityDistribution = { high: 0, moderate: 0, low: 0 };

    for (const index of indexes) {
      distribution[FunctionMeasures.maintainabilityBand(index)]++;
    }

    return distribution;
  }
}
