import type { Node, Tree } from "web-tree-sitter";
import {
  HalsteadCounter,
  isMeaningfulCommentText,
  type CommentInfo,
  type CpdToken,
  type HalsteadCounts,
  type LineIndex,
} from "@qualis/plugin-api";
import { namedChildrenOf, walk } from "./syntax.js";

/** Nodes that are one token when nothing is interpolated into them. */
const ATOMIC = new Set(["string", "regex", "delimited_symbol", "subshell", "rational", "complex"]);

/** A comment with the column of its first character (0-based). */
export interface Comment extends CommentInfo {
  startColumn: number;
  endColumn: number;
}

export interface Tokens {
  leaves: Node[];
  comments: Comment[];
}

const isAtomic = (node: Node) =>
  node.childCount === 0 ||
  (ATOMIC.has(node.type) && namedChildrenOf(node).every((child) => child.type !== "interpolation"));

export function collectTokens(tree: Tree): Tokens {
  const leaves: Node[] = [];
  const comments: Comment[] = [];

  walk(tree.rootNode, (node) => {
    if (node.type === "comment") {
      comments.push({
        text: node.text,
        startLine: node.startPosition.row + 1,
        startColumn: node.startPosition.column,
        // The comment between =begin and =end may take the line break after it.
        endLine: node.endPosition.column === 0 ? node.endPosition.row : node.endPosition.row + 1,
        endColumn: node.endPosition.column,
      });

      return false;
    }

    // The data after __END__ is not code.
    if (node.type === "uninterpreted") {
      return false;
    }

    if (isAtomic(node)) {
      if (node.endIndex > node.startIndex && !node.isMissing) {
        leaves.push(node);
      }

      return false;
    }

    return true;
  });

  return { leaves, comments };
}

/** Adds the lines from `first` to `last` whose text between the two columns passes `test`. */
function markLines(
  [first, startColumn, last, endColumn]: readonly [number, number, number, number],
  lines: LineIndex,
  target: Set<number>,
  test: (text: string) => boolean,
): void {
  for (let line = first; line <= Math.min(last, lines.lineCount); line++) {
    const text = lines.lineText(line);

    if (test(text.slice(line === first ? startColumn : 0, line === last ? endColumn : text.length))) {
      target.add(line);
    }
  }
}

export function codeAndCommentLines(tokens: Tokens, lines: LineIndex) {
  const code = new Set<number>();
  const comment = new Set<number>();

  for (const { startPosition: start, endPosition: end } of tokens.leaves) {
    markLines([start.row + 1, start.column, end.row + 1, end.column], lines, code, (s) => s.trim().length > 0);
  }

  for (const c of tokens.comments) {
    const endColumn = c.endColumn === 0 ? Infinity : c.endColumn;

    markLines([c.startLine, c.startColumn, c.endLine, endColumn], lines, comment, isCommentText);
  }

  return { code, comment };
}

/** The lines that open and close a block comment say nothing. */
const isCommentText = (text: string) => isMeaningfulCommentText(text.replace(/^=(begin|end)\b/, ""));

const OPERANDS = new Set([
  "identifier",
  "constant",
  "instance_variable",
  "class_variable",
  "global_variable",
  "integer",
  "float",
  "rational",
  "complex",
  "character",
  "string",
  "string_content",
  "escape_sequence",
  "heredoc_beginning",
  "heredoc_content",
  "simple_symbol",
  "delimited_symbol",
  "hash_key_symbol",
  "regex",
  "subshell",
  "self",
  "super",
  "true",
  "false",
  "nil",
]);

/** The tokens that close what another one opened: a pair counts once. */
const CLOSING = new Set([")", "]", "}", "end", "heredoc_end"]);

export function halstead(leaves: Node[]): HalsteadCounts {
  const counter = new HalsteadCounter();

  for (const leaf of leaves) {
    if (CLOSING.has(leaf.type)) {
      continue;
    }

    if (OPERANDS.has(leaf.type)) {
      counter.operand(leaf.text);
    } else {
      counter.operator(leaf.text);
    }
  }

  return counter.counts();
}

const LOADS = new Set(["require", "require_relative", "load", "autoload"]);

/** Tokens for duplication detection; the `require` lines at the top level are skipped. */
export function cpdTokens(root: Node, leaves: Node[]): CpdToken[] {
  const loads = namedChildrenOf(root).filter(
    (node) => node.type === "call" && LOADS.has(node.childForFieldName("method")?.text ?? ""),
  );

  return leaves
    .filter((leaf) => !loads.some((load) => leaf.startIndex >= load.startIndex && leaf.endIndex <= load.endIndex))
    .map((leaf) => ({
      image: leaf.text,
      startLine: leaf.startPosition.row + 1,
      endLine: leaf.endPosition.row + 1,
    }));
}
