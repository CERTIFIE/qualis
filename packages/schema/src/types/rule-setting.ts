// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
export type RuleSetting =
  | "off"
  | "on"
  | "blocker"
  | "critical"
  | "major"
  | "minor"
  | "info"
  | {
      enabled?: boolean;
      severity?: "blocker" | "critical" | "major" | "minor" | "info";
      params?: {
        [k: string]: number | string | boolean;
      };
      /**
       * Glob patterns of files where the rule does not apply.
       */
      exclude?: string[];
      /**
       * Code the rule applies to: `main`, `test` or `all`. Overrides the rule's default.
       */
      scope?:
        /**
         * Code a rule applies to: `main` (production code), `test` (test code) or `all`.
         */
        "main" | "test" | "all";
    };
