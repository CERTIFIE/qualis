import ts from "typescript";
import type { LineIndex } from "@qualis/plugin-api";
import { skipParens } from "./syntax.js";

/** The statements that coverage tools count; a block, a declaration and an import are not among them. */
const STATEMENTS: ReadonlySet<ts.SyntaxKind> = new Set([
  ts.SyntaxKind.ExpressionStatement,
  ts.SyntaxKind.IfStatement,
  ts.SyntaxKind.DoStatement,
  ts.SyntaxKind.WhileStatement,
  ts.SyntaxKind.ForStatement,
  ts.SyntaxKind.ForInStatement,
  ts.SyntaxKind.ForOfStatement,
  ts.SyntaxKind.ContinueStatement,
  ts.SyntaxKind.BreakStatement,
  ts.SyntaxKind.ReturnStatement,
  ts.SyntaxKind.WithStatement,
  ts.SyntaxKind.SwitchStatement,
  ts.SyntaxKind.LabeledStatement,
  ts.SyntaxKind.ThrowStatement,
  ts.SyntaxKind.TryStatement,
  ts.SyntaxKind.DebuggerStatement,
]);

/** Whether a node is marked `declare`: what it holds exists for the type checker only. */
const isAmbient = (node: ts.Node) =>
  ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some(({ kind }) => kind === ts.SyntaxKind.DeclareKeyword);

const isStrictDirective = (node: ts.Node) =>
  ts.isExpressionStatement(node) && ts.isStringLiteral(node.expression) && node.expression.text === "use strict";

/** The part of a node that a coverage tool counts as a statement, if any. */
function countedPart(node: ts.Node): ts.Node | undefined {
  if (ts.isVariableDeclaration(node) || ts.isPropertyDeclaration(node)) {
    return node.initializer;
  }

  if (ts.isArrowFunction(node)) {
    return ts.isBlock(node.body) ? undefined : skipParens(node.body);
  }

  // `constructor(private readonly x: X)` assigns the field.
  if (ts.isParameter(node)) {
    return ts.isParameterPropertyDeclaration(node, node.parent) ? node : undefined;
  }

  return STATEMENTS.has(node.kind) && !isStrictDirective(node) ? node : undefined;
}

/**
 * The lines a coverage tool based on statements (Istanbul, Vitest) lists for a file: the first line of each statement,
 * of the value of each variable and class field, of each parameter that is a field too, and of the expression an arrow
 * function returns. Imports, types,
 * signatures, closing braces and the other lines of a statement are not counted, so a file of declarations only has
 * none and does not count as uncovered code when it is missing from the coverage reports.
 */
export function executableLines(sf: ts.SourceFile, lines: LineIndex): number[] {
  const out = new Set<number>();
  const visit = (node: ts.Node): void => {
    if (isAmbient(node)) {
      return;
    }

    const counted = countedPart(node);

    if (counted) {
      out.add(lines.lineOf(counted.getStart(sf)));
    }

    ts.forEachChild(node, visit);
  };

  visit(sf);

  return [...out].sort((a, b) => a - b);
}
