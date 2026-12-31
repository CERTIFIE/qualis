// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { DiagnosticLevel } from "./diagnostic-level.js";

export interface Diagnostic {
  level: DiagnosticLevel;
  source: string;
  message: string;
  path?: string;
}
