// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { ExternalRuleOrigin } from "./external-rule-origin.js";
import type { RuleDefinition } from "./rule-definition.js";

export type ActiveRule = RuleDefinition & {
  plugin: string;
  defaultSeverity: "blocker" | "critical" | "major" | "minor" | "info";
  paramValues: {
    [k: string]: number | string | boolean;
  };
  /**
   * Effective scope of the rule in this analysis.
   */
  scope?: "main" | "test" | "all";
  external?: ExternalRuleOrigin;
};
