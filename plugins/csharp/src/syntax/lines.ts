// Line metrics: tokens, code and comment lines, executable lines.
import type { Node, Tree } from "web-tree-sitter";
import { isMeaningfulCommentText, type LineIndex } from "@qualis/plugin-api";
import { walk } from "./tree.js";
import type { Comment } from "./tree.js";
import { FUNCTION_TYPES } from "./decisions.js";

/** Nodes treated as a single token although tree-sitter gives them children. */
const ATOMIC = new Set(["string_literal", "verbatim_string_literal", "raw_string_literal", "character_literal"]);

export interface Tokens {
  leaves: Node[];
  comments: Comment[];
}

export function collectTokens(tree: Tree): Tokens {
  const leaves: Node[] = [];
  const comments: Comment[] = [];

  walk(tree.rootNode, (node) => {
    if (node.type === "comment") {
      comments.push({ node, text: node.text, startLine: node.startPosition.row + 1, endLine: node.endPosition.row + 1 });

      return false;
    }

    if (ATOMIC.has(node.type) || node.childCount === 0) {
      if (node.endIndex > node.startIndex && !node.isMissing) {
        leaves.push(node);
      }

      return false;
    }

    return true;
  });

  return { leaves, comments };
}

function markLines(node: Node, lines: LineIndex, target: Set<number>, test: (s: string) => boolean): void {
  const first = node.startPosition.row + 1;
  const last = node.endPosition.row + 1;

  if (first === last) {
    if (test(node.text)) {
      target.add(first);
    }

    return;
  }

  for (let line = first; line <= last; line++) {
    const text = lines.lineText(line);
    const from = line === first ? node.startPosition.column : 0;
    const to = line === last ? node.endPosition.column : text.length;

    if (test(text.slice(from, to))) {
      target.add(line);
    }
  }
}

export function codeAndCommentLines(tokens: Tokens, lines: LineIndex) {
  const code = new Set<number>();
  const comment = new Set<number>();

  for (const leaf of tokens.leaves) {
    markLines(leaf, lines, code, (s) => s.trim().length > 0);
  }

  for (const c of tokens.comments) {
    markLines(c.node, lines, comment, isMeaningfulCommentText);
  }

  return { code, comment };
}

/** Statements whose own line is executable; their nested statements are counted on their own. */
const COMPOUND_STATEMENTS = new Set([
  "if_statement",
  "for_statement",
  "foreach_statement",
  "while_statement",
  "do_statement",
  "switch_statement",
  "try_statement",
  "using_statement",
  "lock_statement",
  "fixed_statement",
  "checked_statement",
  "unsafe_statement",
  "labeled_statement",
]);

const NOT_EXECUTABLE = new Set(["block", "empty_statement", "local_function_statement", "global_statement"]);

/**
 * Lines a .NET coverage tool would instrument: statements, the braces of method
 * bodies, expression bodies, field and property initializers and constructor initializers. Declarations
 * without code (interfaces, abstract members, enums) have none.
 */
export function executableLines(tree: Tree): number[] {
  const lines = new Set<number>();
  const span = (node: Node) => {
    for (let l = node.startPosition.row + 1; l <= node.endPosition.row + 1; l++) {
      lines.add(l);
    }
  };

  walk(tree.rootNode, (node) => {
    if (node.type === "comment") {
      return false;
    }

    if (node.type.endsWith("_statement") && !NOT_EXECUTABLE.has(node.type)) {
      if (COMPOUND_STATEMENTS.has(node.type)) {
        lines.add(node.startPosition.row + 1);
      } else {
        span(node);
      }
    } else if (node.type === "block" && node.parent && FUNCTION_TYPES.has(node.parent.type)) {
      // Coverage tools instrument the opening and closing braces of a method body.
      lines.add(node.startPosition.row + 1);
      lines.add(node.endPosition.row + 1);
    } else if (node.type === "arrow_expression_clause" || node.type === "constructor_initializer") {
      span(node);
    } else if (node.type === "variable_declarator" && node.parent?.parent?.type === "field_declaration" && node.namedChildren.length > 1) {
      span(node);
    } else if (node.type === "property_declaration" && node.childForFieldName("value") && node.childForFieldName("value")?.type !== "arrow_expression_clause") {
      span(node.childForFieldName("value")!);
    }

    return true;
  });

  return [...lines].sort((a, b) => a - b);
}
