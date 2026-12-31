// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { LanguageDescriptor } from "./language-descriptor.js";
import type { RuleDefinition } from "./rule-definition.js";

export interface PluginManifest {
  apiVersion: 1;
  kind?: "language" | "rule-pack";
  id: string;
  name: string;
  version: string;
  description?: string;
  homepage?: string;
  /**
   * @minItems 1
   */
  languages: LanguageDescriptor[];
  rules: RuleDefinition[];
}
