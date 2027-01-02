// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { IssueType } from "./issue-type.js";
import type { Reference } from "./reference.js";
import type { RuleParameter } from "./rule-parameter.js";
import type { RuleScope } from "./rule-scope.js";
import type { Severity } from "./severity.js";

export interface RuleDefinition {
  id: string;
  name: string;
  /**
   * @minItems 1
   */
  languages: string[];
  type: IssueType;
  severity: Severity;
  tags: string[];
  enabledByDefault: boolean;
  effortMinutes: number;
  description: string;
  rationale: string;
  exceptions?: string;
  noncompliantExample?: string;
  compliantExample?: string;
  params?: RuleParameter[];
  /**
   * @minItems 1
   */
  references: Reference[];
  supersedes?: string[];
  /**
   * Default code the rule applies to. When absent: `all` for bugs, `main` for the other types.
   */
  scope?: RuleScope;
  /**
   * Rules of other linters that detect the same problem, by linter: `eslint` (ESLint names, also used for Oxlint) and `dotnet` (.NET analyzer ids). When the analysed project configures one of them, its setting decides whether this rule runs and its severity.
   */
  equivalents?: {
    /**
     * @minItems 1
     */
    [k: string]: string[];
  };
}
