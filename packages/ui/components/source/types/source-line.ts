import type { Issue } from "@qualis/schema";
import type { Piece } from "@/lib/line-marks";

/** A line of a file with everything marked on it. */
export interface SourceLine {
  number: number;
  /** The text, cut where its colour or the mark of an issue changes. */
  pieces: Piece[];
  /** Whether the tests ran it, and that in words; null for a line without code or without coverage data. */
  coverage: { state: "ok" | "no" | "part"; text: string } | null;
  isDuplicated: boolean;
  isNew: boolean;
  /** An issue marks a part of the line. */
  hasIssue: boolean;
  /** The issues shown under the line: the ones that end on it. */
  issues: Issue[];
}
