// Halstead operands/operators and the token stream used by the duplication detector.

import ts from "typescript";
import { HalsteadCounter, type CpdToken, type HalsteadCounts, type LineIndex } from "@qualis/plugin-api";

// ---------------------------------------------------------------------------
// Halstead
// ---------------------------------------------------------------------------

const OPERAND_KINDS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.Identifier,
  ts.SyntaxKind.PrivateIdentifier,
  ts.SyntaxKind.StringLiteral,
  ts.SyntaxKind.NumericLiteral,
  ts.SyntaxKind.BigIntLiteral,
  ts.SyntaxKind.RegularExpressionLiteral,
  ts.SyntaxKind.NoSubstitutionTemplateLiteral,
  ts.SyntaxKind.TemplateHead,
  ts.SyntaxKind.TemplateMiddle,
  ts.SyntaxKind.TemplateTail,
  ts.SyntaxKind.JsxText,
  ts.SyntaxKind.TrueKeyword,
  ts.SyntaxKind.FalseKeyword,
  ts.SyntaxKind.NullKeyword,
  ts.SyntaxKind.ThisKeyword,
  ts.SyntaxKind.SuperKeyword,
]);

/** Closing delimiters are counted once with their opening counterpart. */
const IGNORED_KINDS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.CloseParenToken,
  ts.SyntaxKind.CloseBracketToken,
  ts.SyntaxKind.CloseBraceToken,
]);

export function halstead(sf: ts.SourceFile, leaves: ts.Node[]): HalsteadCounts {
  const counter = new HalsteadCounter();

  for (const leaf of leaves) {
    if (IGNORED_KINDS.has(leaf.kind)) {
      continue;
    }

    const image = leaf.getText(sf);

    if (OPERAND_KINDS.has(leaf.kind)) {
      counter.operand(image);
    } else {
      counter.operator(image);
    }
  }

  return counter.counts();
}

/** Leaves whose start lies in [start, end). `leaves` must be sorted. */
export function leavesIn(sf: ts.SourceFile, leaves: ts.Node[], starts: number[], start: number, end: number): ts.Node[] {
  let lo = 0;
  let hi = starts.length;

  while (lo < hi) {
    const mid = (lo + hi) >> 1;

    if (starts[mid]! < start) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }

  const out: ts.Node[] = [];

  for (let i = lo; i < leaves.length && starts[i]! < end; i++) {
    out.push(leaves[i]!);
  }

  return out;
}

// ---------------------------------------------------------------------------
// Duplication tokens
// ---------------------------------------------------------------------------

/** Tokens for duplication detection; import/export-from declarations are skipped. */
export function cpdTokens(sf: ts.SourceFile, leaves: ts.Node[], lines: LineIndex): CpdToken[] {
  const skipped: [number, number][] = [];

  for (const statement of sf.statements) {
    if (
      ts.isImportDeclaration(statement) ||
      ts.isImportEqualsDeclaration(statement) ||
      (ts.isExportDeclaration(statement) && statement.moduleSpecifier)
    ) {
      skipped.push([statement.getStart(sf), statement.end]);
    }
  }

  const out: CpdToken[] = [];
  let k = 0;

  for (const leaf of leaves) {
    const start = leaf.getStart(sf);

    while (k < skipped.length && skipped[k]![1] <= start) {
      k++;
    }

    if (k < skipped.length && start >= skipped[k]![0]) {
      continue;
    }

    out.push({ image: leaf.getText(sf), startLine: lines.lineOf(start), endLine: lines.lineOf(Math.max(start, leaf.end - 1)) });
  }

  return out;
}
