import type { Node, Parser } from "web-tree-sitter";
import type { FileMeasures, LineIndex, RuleDefinition, TextRange } from "@qualis/plugin-api";
import type { FunctionInfo } from "./structure.js";
import type { ProjectFacts } from "./project.js";
import type { Comment } from "./tokens.js";

export const LANGUAGES = ["csharp"];

export interface RuleContext {
  params: Record<string, number | string | boolean>;
  /** Names of `const` fields and locals declared in the file. */
  constants: ReadonlySet<string>;
  /** What is known about the whole project. */
  project: ProjectFacts;
  /** The whole file. */
  root: Node;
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
