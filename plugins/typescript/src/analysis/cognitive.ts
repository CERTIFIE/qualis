// Cognitive complexity and maximum nesting depth of a function.
import ts from "typescript";
import { isFunctionWithBody } from "./functions.js";
import type { FunctionNode } from "./functions.js";
import { LOGICAL } from "./cyclomatic.js";

const unwrapParens = (node: ts.Node): ts.Node => {
  let n = node.parent;

  while (n && ts.isParenthesizedExpression(n)) {
    n = n.parent;
  }

  return n;
};

function isLogical(node: ts.Node): node is ts.BinaryExpression {
  return ts.isBinaryExpression(node) && LOGICAL.has(node.operatorToken.kind);
}

/** Operators of a flattened sequence of && / || (through parentheses), in source order. */
function logicalSequence(node: ts.Node, out: ts.SyntaxKind[], members: Set<ts.Node>): void {
  let n = node;

  while (ts.isParenthesizedExpression(n)) {
    n = n.expression;
  }

  if (!isLogical(n)) {
    return;
  }

  members.add(n);
  logicalSequence(n.left, out, members);
  out.push(n.operatorToken.kind);
  logicalSequence(n.right, out, members);
}

export function functionName(fn: FunctionNode): string | undefined {
  if (fn.name && (ts.isIdentifier(fn.name) || ts.isPrivateIdentifier(fn.name))) {
    return fn.name.text;
  }

  const parent = fn.parent;

  if (parent && ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) {
    return parent.name.text;
  }

  return undefined;
}

/**
 * Cognitive complexity of a function (G. A. Campbell, "Cognitive Complexity",
 * SonarSource 2017-2023): +1 for each break in linear flow, plus the current
 * nesting level for structures that nest; shorthand such as `?.` and `??` is ignored.
 */
export function cognitiveComplexity(root: ts.Node, ownName?: string, stopAtFunctions = false): number {
  let total = 0;
  const counted = new Set<ts.Node>();

  const visit = (node: ts.Node, nesting: number): void => {
    switch (node.kind) {
      case ts.SyntaxKind.IfStatement: {
        const s = node as ts.IfStatement;
        const isElseIf = ts.isIfStatement(s.parent) && s.parent.elseStatement === s;

        total += isElseIf ? 1 : 1 + nesting;
        visit(s.expression, nesting);
        visit(s.thenStatement, nesting + 1);

        if (s.elseStatement) {
          if (ts.isIfStatement(s.elseStatement)) {
            visit(s.elseStatement, nesting);
          } else {
            total += 1;
            visit(s.elseStatement, nesting + 1);
          }
        }

        return;
      }
      case ts.SyntaxKind.ConditionalExpression: {
        const c = node as ts.ConditionalExpression;

        total += 1 + nesting;
        visit(c.condition, nesting);
        visit(c.whenTrue, nesting + 1);
        visit(c.whenFalse, nesting + 1);

        return;
      }
      case ts.SyntaxKind.SwitchStatement: {
        const s = node as ts.SwitchStatement;

        total += 1 + nesting;
        visit(s.expression, nesting);
        visit(s.caseBlock, nesting + 1);

        return;
      }
      case ts.SyntaxKind.ForStatement:
      case ts.SyntaxKind.ForInStatement:
      case ts.SyntaxKind.ForOfStatement:
      case ts.SyntaxKind.WhileStatement:
      case ts.SyntaxKind.DoStatement: {
        total += 1 + nesting;
        const body = (node as ts.IterationStatement).statement;

        ts.forEachChild(node, (child) => visit(child, child === body ? nesting + 1 : nesting));

        return;
      }
      case ts.SyntaxKind.CatchClause:
        total += 1 + nesting;
        ts.forEachChild(node, (child) => visit(child, nesting + 1));

        return;
      case ts.SyntaxKind.BreakStatement:
      case ts.SyntaxKind.ContinueStatement:
        if ((node as ts.BreakOrContinueStatement).label) {
          total += 1;
        }

        return;
      case ts.SyntaxKind.BinaryExpression:
        if (isLogical(node) && !counted.has(node)) {
          const parent = unwrapParens(node);

          if (!(parent && isLogical(parent))) {
            const ops: ts.SyntaxKind[] = [];

            logicalSequence(node, ops, counted);
            total += 1;

            for (let i = 1; i < ops.length; i++) {
              if (ops[i] !== ops[i - 1]) {
                total += 1;
              }
            }
          }
        }

        break;
      case ts.SyntaxKind.CallExpression: {
        const callee = (node as ts.CallExpression).expression;

        if (ownName) {
          const name = ts.isIdentifier(callee)
            ? callee.text
            : ts.isPropertyAccessExpression(callee) && callee.expression.kind === ts.SyntaxKind.ThisKeyword
              ? callee.name.text
              : undefined;

          if (name === ownName) {
            total += 1;
          }
        }

        break;
      }
      default:
        if (node !== root && isFunctionWithBody(node)) {
          // Nested functions add nesting to the enclosing one (or are scored on their own).
          if (!stopAtFunctions) {
            ts.forEachChild(node, (child) => visit(child, nesting + 1));
          }

          return;
        }
    }

    ts.forEachChild(node, (child) => visit(child, nesting));
  };

  ts.forEachChild(root, (child) => visit(child, 0));

  return total;
}

const NESTING_KINDS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.IfStatement,
  ts.SyntaxKind.ForStatement,
  ts.SyntaxKind.ForInStatement,
  ts.SyntaxKind.ForOfStatement,
  ts.SyntaxKind.WhileStatement,
  ts.SyntaxKind.DoStatement,
  ts.SyntaxKind.SwitchStatement,
  ts.SyntaxKind.TryStatement,
]);

/** Deepest nesting of control structures in a function body (else-if chains count as one level). */
export function maxNestingDepth(fn: FunctionNode): number {
  let max = 0;
  const visit = (node: ts.Node, depth: number) => {
    if (isFunctionWithBody(node)) {
      return;
    }

    let next = depth;

    if (NESTING_KINDS.has(node.kind)) {
      const elseIf = ts.isIfStatement(node) && ts.isIfStatement(node.parent) && node.parent.elseStatement === node;

      if (!elseIf) {
        next = depth + 1;
      }

      max = Math.max(max, next);
    }

    ts.forEachChild(node, (child) => visit(child, next));
  };

  if (fn.body) {
    ts.forEachChild(fn.body, (child) => visit(child, 0));
  }

  return max;
}
