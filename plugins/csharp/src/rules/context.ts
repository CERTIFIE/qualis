// Shared types of the C# rules.
import type { Node, Parser } from "web-tree-sitter";
import { type FileMeasures, type LineIndex, type RuleDefinition, type TextRange } from "@qualis/plugin-api";
import { type Comment, type FunctionInfo } from "../syntax.js";

export const LANGUAGES = ["csharp"];

export interface RuleContext {
  params: Record<string, number | string | boolean>;
  /** Names of `const` fields and locals declared in the file. */
  constants: ReadonlySet<string>;
  lines: LineIndex;
  comments: Comment[];
  functions: FunctionInfo[];
  measures: FileMeasures;
  /** Parser for re-parsing snippets (commented-out code detection). */
  parser: Parser;
  report(target: Node | TextRange, message: string, options?: { effortMinutes?: number }): void;
}

export interface Rule {
  definition: RuleDefinition;
  visit?: (node: Node, ctx: RuleContext) => void;
  check?: (ctx: RuleContext) => void;
}
