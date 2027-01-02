import type { Node, Parser } from "web-tree-sitter";
import type { FileMeasures, LineIndex, MarkupElement, RuleImplementation, TextRange } from "@qualis/plugin-api";
import type { ProjectFacts } from "./project.js";
import type { FunctionInfo } from "./structure.js";
import type { Comment } from "./tokens.js";

export const RUBY = "ruby";
export const ERB = "erb";

/** The languages of the rules about Ruby code, and of those that also read the code inside ERB templates. */
export const LANGUAGES = [RUBY];
export const WITH_TEMPLATES = [RUBY, ERB];

export interface RuleContext {
  params: Record<string, number | string | boolean>;
  /** The path of the file in the project, with forward slashes. */
  path: string;
  /** Names of the constants the file sets to a constant value. */
  constants: ReadonlySet<string>;
  /** The body of each heredoc, by the id of the node that announces it (`<<~SQL`). */
  heredocs: ReadonlyMap<number, Node>;
  /** What is known about the whole project. */
  project: ProjectFacts;
  /** The HTML elements of a template; none in a Ruby file. */
  markup: readonly MarkupElement[];
  lines: LineIndex;
  comments: Comment[];
  functions: FunctionInfo[];
  measures: FileMeasures;
  /** Parser for re-parsing snippets (commented-out code detection). */
  parser: Parser;
  report(target: Node | TextRange, message: string, options?: { effortMinutes?: number }): void;
}

/** What the rules need to read an expression. */
export type Names = Pick<RuleContext, "constants" | "heredocs">;

export type Rule = RuleImplementation<Node, RuleContext>;
