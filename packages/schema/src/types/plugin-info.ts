// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
export interface PluginInfo {
  id: string;
  name: string;
  version: string;
  apiVersion: number;
  transport: "module" | "process";
  languages: string[];
  kind: "language" | "rule-pack";
}
