import ts from "typescript";
import { isMeaningfulCommentText, type CommentInfo, type CpdToken, type LineIndex } from "@qualis/plugin-api";

export interface Comment extends CommentInfo {
  pos: number;
  end: number;
  kind: ts.CommentKind;
}

const isJsDocNode = (node: ts.Node) =>
  node.kind >= ts.SyntaxKind.FirstJSDocNode && node.kind <= ts.SyntaxKind.LastJSDocNode;

/** Whether a node without children is a token with text. */
function isToken(leaf: ts.Node, sf: ts.SourceFile): boolean {
  if (leaf.kind === ts.SyntaxKind.EndOfFileToken || (ts.isJsxText(leaf) && leaf.containsOnlyTriviaWhiteSpaces)) {
    return false;
  }

  return leaf.getStart(sf) < leaf.end;
}

/** All leaf tokens of a source file in order (JSDoc and zero-width tokens excluded). */
export function collectLeaves(sf: ts.SourceFile): ts.Node[] {
  const out: ts.Node[] = [];
  const visit = (node: ts.Node) => {
    if (isJsDocNode(node)) {
      return;
    }

    const children = node.getChildren(sf);

    if (children.length === 0 && isToken(node, sf)) {
      out.push(node);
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
function markLines(
  text: string,
  start: number,
  end: number,
  lines: LineIndex,
  target: Set<number>,
  test: (s: string) => boolean,
) {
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

/** Index of the first of the sorted positions that is not before `position`. */
function indexFrom(positions: readonly number[], position: number): number {
  let low = 0;
  let high = positions.length;

  while (low < high) {
    const middle = Math.floor((low + high) / 2);

    if ((positions[middle] ?? position) < position) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }

  return low;
}

/** Leaves whose start lies in [start, end); `starts` holds the start of each leaf, in order. */
export function leavesIn(leaves: ts.Node[], starts: readonly number[], start: number, end: number): ts.Node[] {
  return leaves.slice(indexFrom(starts, start), indexFrom(starts, end));
}

const isImportOrReExport = (statement: ts.Statement) =>
  ts.isImportDeclaration(statement) ||
  ts.isImportEqualsDeclaration(statement) ||
  (ts.isExportDeclaration(statement) && statement.moduleSpecifier !== undefined);

/** Tokens for duplication detection; import/export-from declarations are skipped. */
export function cpdTokens(sf: ts.SourceFile, leaves: ts.Node[], lines: LineIndex): CpdToken[] {
  const skipped = sf.statements.filter(isImportOrReExport);
  const out: CpdToken[] = [];
  let k = 0;

  for (const leaf of leaves) {
    const start = leaf.getStart(sf);

    while ((skipped[k]?.end ?? Infinity) <= start) {
      k++;
    }

    if (start >= (skipped[k]?.getStart(sf) ?? Infinity)) {
      continue;
    }

    out.push({
      image: leaf.getText(sf),
      startLine: lines.lineOf(start),
      endLine: lines.lineOf(Math.max(start, leaf.end - 1)),
    });
  }

  return out;
}
