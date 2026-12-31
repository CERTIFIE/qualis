// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { CommitHistory } from "./commit-history.js";

export interface VcsInfo {
  type: "git";
  revision: string | null;
  branch: string | null;
  dirty: boolean;
  /**
   * Folder of the project relative to the root of the work tree, with forward slashes (empty at the root).
   */
  projectPath?: string;
  history?: CommitHistory;
}
