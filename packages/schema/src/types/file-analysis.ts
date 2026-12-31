// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { CpdToken } from "./cpd-token.js";
import type { FileMeasures } from "./file-measures.js";
import type { FunctionMetrics } from "./function-metrics.js";
import type { HalsteadCounts } from "./halstead-counts.js";
import type { PluginDiagnostic } from "./plugin-diagnostic.js";
import type { PluginIssue } from "./plugin-issue.js";

export interface FileAnalysis {
  issues: PluginIssue[];
  measures: FileMeasures;
  codeLines?: number[];
  cpdTokens?: CpdToken[];
  diagnostics?: PluginDiagnostic[];
  functions?: FunctionMetrics[];
  halstead?: HalsteadCounts;
  /**
   * Lines a coverage tool would count as executable; lines to cover of files missing from the coverage reports.
   */
  executableLines?: number[];
}
