// Basic tree helpers: comments, ranges and a depth-first walk.
import type { Node } from "web-tree-sitter";
import { type CommentInfo, type TextRange } from "@qualis/plugin-api";

export interface Comment extends CommentInfo {
  node: Node;
}

/** 1-based text range of a node. */
export function rangeOf(node: Node): TextRange {
  return {
    startLine: node.startPosition.row + 1,
    startColumn: node.startPosition.column + 1,
    endLine: node.endPosition.row + 1,
    endColumn: node.endPosition.column + 1,
  };
}

/** Depth-first walk; return false from `enter` to skip a subtree. */
export function walk(node: Node, enter: (node: Node) => boolean | void): void {
  if (enter(node) === false) {
    return;
  }

  for (const child of node.children) {
    if (child) {
      walk(child, enter);
    }
  }
}
