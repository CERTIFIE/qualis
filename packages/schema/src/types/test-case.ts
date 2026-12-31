// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { TestStatus } from "./test-status.js";

export interface TestCase {
  name: string;
  className?: string;
  status: TestStatus;
  durationMs: number;
  message?: string;
}
