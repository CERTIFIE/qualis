import type { Node, Tree } from "web-tree-sitter";
import {
  HalsteadCounter,
  isMeaningfulCommentText,
  type CommentInfo,
  type CpdToken,
  type HalsteadCounts,
  type LineIndex,
} from "@qualis/plugin-api";
import { walk } from "./syntax.js";

/** Nodes treated as a single token although tree-sitter gives them children. */
const ATOMIC = new Set(["string_literal", "verbatim_string_literal", "raw_string_literal", "character_literal"]);

export interface Comment extends CommentInfo {
  node: Node;
}

export interface Tokens {
  leaves: Node[];
  comments: Comment[];
}

export function collectTokens(tree: Tree): Tokens {
  const leaves: Node[] = [];
  const comments: Comment[] = [];

  walk(tree.rootNode, (node) => {
    if (node.type === "comment") {
      comments.push({
        node,
        text: node.text,
        startLine: node.startPosition.row + 1,
        endLine: node.endPosition.row + 1,
      });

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

const OPERANDS = new Set([
  "identifier",
  "integer_literal",
  "real_literal",
  "boolean_literal",
  "null_literal",
  "character_literal",
  "string_literal",
  "verbatim_string_literal",
  "raw_string_literal",
  "string_content",
  "this",
  "base",
  "true",
  "false",
  "null",
]);

const IGNORED = new Set([")", "]", "}"]);

export function halstead(leaves: Node[]): HalsteadCounts {
  const counter = new HalsteadCounter();

  for (const leaf of leaves) {
    if (IGNORED.has(leaf.type)) {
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

/** Whether a token is part of a `using` or `extern alias` directive. */
function isInDirective(leaf: Node): boolean {
  for (let p = leaf.parent; p; p = p.parent) {
    if (p.type === "using_directive" || p.type === "extern_alias_directive") {
      return true;
    }

    if (p.type.endsWith("_declaration") || p.type === "compilation_unit") {
      return false;
    }
  }

  return false;
}

/** Tokens for duplication detection; `using` directives are skipped. */
export function cpdTokens(leaves: Node[]): CpdToken[] {
  return leaves
    .filter((leaf) => !isInDirective(leaf))
    .map((leaf) => ({
      image: leaf.text,
      startLine: leaf.startPosition.row + 1,
      endLine: leaf.endPosition.row + 1,
    }));
}
