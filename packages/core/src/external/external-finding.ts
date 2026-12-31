import type { TextRange } from "@qualis/schema";

/** SARIF result level; ESLint severities 2 and 1 map to `error` and `warning`. */
export type ExternalLevel = "error" | "warning" | "note" | "none";

/** One issue read from an external report. */
export interface ExternalFinding {
  /** Rule id in Qualis: `external:<tool>:<rule>`. */
  id: string;
  /** Project-relative path with forward slashes. */
  path: string;
  range: TextRange;
  message: string;
  level: ExternalLevel;
}
