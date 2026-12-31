// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
export interface ExternalRuleOrigin {
  /**
   * Name of the tool as written in the report, e.g. ESLint.
   */
  tool: string;
  /**
   * Rule id in the tool, e.g. react-hooks/exhaustive-deps.
   */
  ruleId: string;
  helpUri?: string;
}
