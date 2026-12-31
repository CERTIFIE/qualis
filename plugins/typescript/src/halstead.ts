import ts from "typescript";
import { HalsteadCounter, type HalsteadCounts } from "@qualis/plugin-api";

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
