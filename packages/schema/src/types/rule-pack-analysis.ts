// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { PluginDiagnostic } from "./plugin-diagnostic.js";
import type { PluginIssue } from "./plugin-issue.js";

export interface RulePackAnalysis {
  issues: PluginIssue[];
  diagnostics?: PluginDiagnostic[];
}
