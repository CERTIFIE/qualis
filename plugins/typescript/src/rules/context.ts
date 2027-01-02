import ts from "typescript";
import type { FileMeasures, LineIndex, PluginIssue, RuleDefinition, TextRange } from "@qualis/plugin-api";
import type { FunctionInfo } from "../functions.js";
import type { Comment } from "../tokens.js";
import type { ProjectFacts } from "../project.js";
import type { ImportBinding } from "./imports.js";

export const LANGUAGES = ["typescript", "javascript"];

export interface RuleContext {
  sf: ts.SourceFile;
  /** Type checker; undefined when the file is analysed without a program. */
  checker: ts.TypeChecker | undefined;
  /** Effective parameters of the rule being run. */
  params: Record<string, number | string | boolean>;
  /** What is known about the whole project. */
  project: ProjectFacts;
  lines: LineIndex;
  comments: Comment[];
  functions: FunctionInfo[];
  measures: FileMeasures;
  /** Local name → imported module binding (ES imports and CommonJS require). */
  imports: Map<string, ImportBinding>;
  /** Semantic diagnostics of the file (only when type information is available). */
  semanticDiagnostics: readonly ts.Diagnostic[];
  report(target: ts.Node | TextRange, message: string, options?: { effortMinutes?: number }): void;
}

export interface Rule {
  definition: RuleDefinition;
  /** Called for every node of the file. */
  visit?: (node: ts.Node, ctx: RuleContext) => void;
  /** Called once per file, after the visit. */
  check?: (ctx: RuleContext) => void;
}

function rangeOf(sf: ts.SourceFile, lines: LineIndex, node: ts.Node): TextRange {
  return lines.range(node.getStart(sf), node.end);
}

export function toIssue(
  ruleId: string,
  sf: ts.SourceFile,
  lines: LineIndex,
  target: ts.Node | TextRange,
  message: string,
  effortMinutes?: number,
): PluginIssue {
  const range = "kind" in target ? rangeOf(sf, lines, target) : target;
  const issue: PluginIssue = { ruleId, message, range };

  if (effortMinutes !== undefined) {
    issue.effortMinutes = effortMinutes;
  }

  return issue;
}

/** Where an issue about a whole function is placed: its name, or the first token of a function without one. */
export const headOf = ({ node }: FunctionInfo, ctx: RuleContext): ts.Node => node.name ?? node.getChildAt(0, ctx.sf);
