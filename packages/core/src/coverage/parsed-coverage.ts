import type { FileLines } from "./line-coverage.js";

/** A coverage report as read: its files by the path the report writes, and the source roots it names (Cobertura). */
export interface ParsedCoverage {
  sources: string[];
  files: Map<string, FileLines>;
}
