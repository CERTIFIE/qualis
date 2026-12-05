// Types and helpers shared by the importers of external issue reports.
import { realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { TextRange } from "@qualis/schema";
import { relativeTo } from "./paths.js";

/** SARIF result level; ESLint severities 2 and 1 map to `error` and `warning`. */
export type ExternalLevel = "error" | "warning" | "note" | "none";

/** One issue read from an external report. */
export interface ExternalFinding {
  /** Rule id in Qualis: `external:<tool>:<rule>`. */
  id: string;
  /** Project-relative path with forward slashes. */
  path: string;
  range: TextRange;
  message: string;
  level: ExternalLevel;
}

/** What a report says about one rule of the tool. */
export interface ExternalRuleInfo {
  id: string;
  /** Tool name as written in the report. */
  tool: string;
  /** Rule id in the tool. */
  ruleId: string;
  name: string;
  description?: string;
  helpUri?: string;
  /** The tool tags the rule as a security finding. */
  security: boolean;
}

export interface ExternalImport {
  findings: ExternalFinding[];
  rules: Map<string, ExternalRuleInfo>;
  /** Issues on files outside the project root. */
  outside: number;
  /** Issues on files that do not belong to the report's own project (`accept`). */
  otherProject: number;
  warnings: string[];
}

/** A report to import, optionally restricted to the files of one build project. */
export interface ExternalReportInput {
  /** Absolute path of the report. */
  file: string;
  /** Keeps only the issues of files this returns true for (project-relative paths). */
  accept?: (path: string) => boolean;
  /** Keeps only the runs of the C# and Visual Basic compilers (build error logs). */
  compilerOnly?: boolean;
}

export const LEVEL_RANK: Record<ExternalLevel, number> = { none: 0, note: 1, warning: 2, error: 3 };

/** Highest of two levels. */
export function maxLevel(a: ExternalLevel, b: ExternalLevel): ExternalLevel {
  return LEVEL_RANK[a] >= LEVEL_RANK[b] ? a : b;
}

/** Short lowercase name of a tool, used in rule ids. */
export function toolSlug(tool: string): string {
  if (/visual (c#|basic)|roslyn/i.test(tool)) {
    // the name is localised: "Compilatore Microsoft (R) Visual C#"
    return "roslyn";
  }

  return tool.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[^a-z0-9]+|-+$/g, "") || "tool";
}

/** Qualis id of a rule of another tool. */
export function externalRuleId(tool: string, ruleId: string): string {
  return `external:${toolSlug(tool)}:${ruleId}`;
}

export function normalizeRange(startLine: unknown, startColumn: unknown, endLine: unknown, endColumn: unknown): TextRange {
  const int = (v: unknown, fallback: number) => (typeof v === "number" && Number.isInteger(v) && v >= 1 ? v : fallback);
  const sl = int(startLine, 1);
  const sc = int(startColumn, 1);
  const el = Math.max(int(endLine, sl), sl);
  let ec = int(endColumn, sc + 1);

  if (el === sl && ec <= sc) {
    ec = sc + 1;
  }

  return { startLine: sl, startColumn: sc, endLine: el, endColumn: ec };
}

/** Resolves a path or URI of a report to a project-relative path; null when outside the project. */
export function projectPath(location: string, baseDir: string, roots: string[]): string | null {
  let absolute: string;

  try {
    absolute = location.startsWith("file:") ? fileURLToPath(location) : path.resolve(baseDir, decodeURIComponent(location));
  } catch {
    return null;
  }

  for (const root of roots) {
    const rel = relativeTo(root, absolute);

    if (rel !== null) {
      return rel;
    }
  }

  try {
    return relativeTo(roots[roots.length - 1]!, realpathSync(absolute));
  } catch {
    return null;
  }
}

export type Json = Record<string, any>;
