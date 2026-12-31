// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { ExternalRuleOrigin } from "./external-rule-origin.js";
import type { IssueType } from "./issue-type.js";
import type { Reference } from "./reference.js";
import type { RuleScope } from "./rule-scope.js";
import type { Severity } from "./severity.js";

export interface ExternalRule {
  id: string;
  name: string;
  languages: string[];
  type: IssueType;
  severity: Severity;
  tags: string[];
  enabledByDefault: boolean;
  effortMinutes: number;
  description: string;
  rationale: string;
  references: Reference[];
  plugin: "external";
  defaultSeverity: Severity;
  paramValues: Record<string, never>;
  scope?: RuleScope;
  external: ExternalRuleOrigin;
}
