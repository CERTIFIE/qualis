// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { FileCoverage } from "./file-coverage.js";
import type { FunctionReport } from "./function-report.js";
import type { HalsteadMeasures } from "./halstead-measures.js";

export interface FileReport {
  path: string;
  language: string;
  plugin: string;
  measures: {
    lines: number;
    ncloc: number;
    commentLines: number;
    functions: number;
    classes: number;
    statements: number;
    complexity: number;
    cognitiveComplexity: number;
    issues: number;
    duplicatedLines: number;
    technicalDebtMinutes: number;
    halstead: null | HalsteadMeasures;
    maintainabilityIndex: number | null;
  };
  newLines?: number[];
  coverage?: FileCoverage;
  source?: string;
  functions: FunctionReport[];
  sha256?: string;
  /**
   * True for test code (`tests.sources`).
   */
  test?: boolean;
}
