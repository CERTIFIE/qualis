import type { TextRange } from "@qualis/schema";

/** The bidirectional control characters of a line. */
export interface BidirectionalFinding {
  /** From the first to the last character. */
  range: TextRange;
  /** The characters, each once, as `U+202E (right-to-left override)`. */
  characters: string[];
}
