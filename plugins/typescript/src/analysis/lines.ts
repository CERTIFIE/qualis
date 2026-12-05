// Line metrics: leaves, comments, code and comment lines.
import ts from "typescript";
import { isMeaningfulCommentText, type LineIndex } from "@qualis/plugin-api";
import type { Comment } from "./functions.js";

const isJsDocNode = (node: ts.Node) =>
  node.kind >= ts.SyntaxKind.FirstJSDocNode && node.kind <= ts.SyntaxKind.LastJSDocNode;

/** All leaf tokens of a source file in order (JSDoc and zero-width tokens excluded). */
export function collectLeaves(sf: ts.SourceFile): ts.Node[] {
  const out: ts.Node[] = [];
  const visit = (node: ts.Node) => {
    if (isJsDocNode(node)) {
      return;
    }

    const children = node.getChildren(sf);

    if (children.length === 0) {
      if (node.kind === ts.SyntaxKind.EndOfFileToken) {
        return;
      }

      if (node.kind === ts.SyntaxKind.JsxText && (node as ts.JsxText).containsOnlyTriviaWhiteSpaces) {
        return;
      }

      if (node.getStart(sf) >= node.end) {
        return;
      }

      out.push(node);

      return;
    }

    for (const child of children) {
      visit(child);
    }
  };

  visit(sf);

  return out;
}

/** Comments of a file, read from the trivia around each token. */
export function collectComments(sf: ts.SourceFile, leaves: ts.Node[], lines: LineIndex): Comment[] {
  const text = sf.text;
  const seen = new Set<number>();
  const out: Comment[] = [];
  const add = (ranges: ts.CommentRange[] | undefined) => {
    for (const range of ranges ?? []) {
      if (seen.has(range.pos)) {
        continue;
      }

      seen.add(range.pos);
      out.push({
        pos: range.pos,
        end: range.end,
        kind: range.kind,
        text: text.slice(range.pos, range.end),
        startLine: lines.lineOf(range.pos),
        endLine: lines.lineOf(Math.max(range.pos, range.end - 1)),
      });
    }
  };

  for (const leaf of leaves) {
    if (leaf.kind === ts.SyntaxKind.JsxText) {
      continue;
    }

    add(ts.getLeadingCommentRanges(text, leaf.pos));
    // Comments after a token on the same line are trailing trivia of that token.
    add(ts.getTrailingCommentRanges(text, leaf.end));
  }

  add(ts.getLeadingCommentRanges(text, sf.endOfFileToken.pos));

  return out.sort((a, b) => a.pos - b.pos);
}

/** Marks the lines of [start, end) that contain non-whitespace text. */
function markLines(text: string, start: number, end: number, lines: LineIndex, target: Set<number>, test: (s: string) => boolean) {
  const first = lines.lineOf(start);
  const last = lines.lineOf(Math.max(start, end - 1));

  if (first === last) {
    if (test(text.slice(start, end))) {
      target.add(first);
    }

    return;
  }

  for (let line = first; line <= last; line++) {
    const lineText = lines.lineText(line);
    // Clip to the token on the first and last line.
    const from = line === first ? lines.position(start).column - 1 : 0;
    const to = line === last ? lines.position(end).column - 1 : lineText.length;

    if (test(lineText.slice(from, to))) {
      target.add(line);
    }
  }
}

export function codeAndCommentLines(sf: ts.SourceFile, leaves: ts.Node[], comments: Comment[], lines: LineIndex) {
  const code = new Set<number>();
  const comment = new Set<number>();
  const nonBlank = (s: string) => s.trim().length > 0;

  for (const leaf of leaves) {
    markLines(sf.text, leaf.getStart(sf), leaf.end, lines, code, nonBlank);
  }

  for (const c of comments) {
    markLines(sf.text, c.pos, c.end, lines, comment, isMeaningfulCommentText);
  }

  return { code, comment };
}
