// Reaching definitions inside a file, for the rules that follow how a value was built (SQL).
import ts from "typescript";
import { skipParens } from "../syntax.js";
import { bindingOf, type NameScope } from "./scopes.js";

/** Whether a variable declaration is `const`. */
export function isConst(declaration: ts.VariableDeclaration): boolean {
  return (ts.getCombinedNodeFlags(declaration) & ts.NodeFlags.Const) !== 0;
}

/** A definition of a variable: its initializer, an assignment (`x = …`) or an append (`x += …`). */
interface Definition {
  kind: "init" | "assign" | "append";
  value: ts.Expression;
}

/** The function (or file) a declaration belongs to: where its assignments can be. */
function container(node: ts.Node): ts.Node {
  for (let n = node.parent; n; n = n.parent) {
    if (ts.isFunctionLike(n) || ts.isSourceFile(n)) {
      return n;
    }
  }

  return node.getSourceFile();
}

/**
 * Every definition of a variable in its function, in source order (a flow-insensitive "may" analysis: each one may
 * reach a use). Assignments in nested functions (closures) count too.
 */
export function definitionsOf(declaration: ts.VariableDeclaration, scope: NameScope): Definition[] {
  const out: Definition[] = [];

  if (declaration.initializer) {
    out.push({ kind: "init", value: declaration.initializer });
  }

  if (isConst(declaration) || !ts.isIdentifier(declaration.name)) {
    return out;
  }

  const name = declaration.name.text;
  const visit = (node: ts.Node): void => {
    if (ts.isBinaryExpression(node) && ts.isIdentifier(node.left) && node.left.text === name) {
      const op = node.operatorToken.kind;

      if (
        (op === ts.SyntaxKind.EqualsToken || op === ts.SyntaxKind.PlusEqualsToken) &&
        bindingOf(node.left, scope) === declaration
      ) {
        out.push({ kind: op === ts.SyntaxKind.EqualsToken ? "assign" : "append", value: node.right });
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(container(declaration));

  return out;
}

/** Whether `expr` mentions the variable of `declaration` (as in `sql = sql + "…"`). */
export function mentions(expr: ts.Expression, declaration: ts.Declaration, scope: NameScope): boolean {
  let found = false;
  const visit = (node: ts.Node): void => {
    if (found) {
      return;
    }

    if (ts.isIdentifier(node) && bindingOf(node, scope) === declaration) {
      found = true;
    } else {
      ts.forEachChild(node, visit);
    }
  };

  visit(skipParens(expr));

  return found;
}

/** Arguments of `name.push(…)` calls on an array variable, in its function. */
export function pushedInto(declaration: ts.VariableDeclaration, scope: NameScope): ts.Expression[] {
  if (!ts.isIdentifier(declaration.name)) {
    return [];
  }

  const name = declaration.name.text;
  const out: ts.Expression[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ["push", "unshift"].includes(node.expression.name.text) &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === name &&
      bindingOf(node.expression.expression, scope) === declaration
    ) {
      out.push(...node.arguments);
    }

    ts.forEachChild(node, visit);
  };

  visit(container(declaration));

  return out;
}
