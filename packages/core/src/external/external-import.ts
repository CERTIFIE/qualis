import type { ExternalFinding } from "./external-finding.js";
import type { ExternalRuleInfo } from "./external-rule-info.js";

/** The issues and rules read from the external reports, with what was left out and why. */
export interface ExternalImport {
  findings: ExternalFinding[];
  rules: Map<string, ExternalRuleInfo>;
  /** Issues on files outside the project root. */
  outside: number;
  /** Issues on files that do not belong to the report's own project (`accept`). */
  otherProject: number;
  warnings: string[];
}
