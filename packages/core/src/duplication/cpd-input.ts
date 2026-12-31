import type { CpdToken } from "@qualis/schema";

/** The tokens of a file, for the duplication detection. */
export interface CpdInput {
  path: string;
  tokens: CpdToken[];
}
