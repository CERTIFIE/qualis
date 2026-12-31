// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { PhaseName } from "./phase-name.js";

export interface AnalysisPhase {
  name: PhaseName;
  durationMs: number;
}
