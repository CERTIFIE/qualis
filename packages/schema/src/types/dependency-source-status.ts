// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { DependencySourceId } from "./dependency-source-id.js";

export interface DependencySourceStatus {
  id: DependencySourceId;
  name: string;
  status: "ok" | "partial" | "failed" | "disabled";
  checked: number;
  total: number;
  fromCache: number;
  staleSince?: string;
  authenticated?: boolean;
  message?: string;
}
