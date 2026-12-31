import ts from "typescript";
import type { FunctionMetrics } from "@qualis/plugin-api";

export type FunctionNode =
  | ts.FunctionDeclaration
  | ts.MethodDeclaration
  | ts.ConstructorDeclaration
  | ts.GetAccessorDeclaration
  | ts.SetAccessorDeclaration
  | ts.FunctionExpression
  | ts.ArrowFunction;

export interface FunctionInfo {
  node: FunctionNode;
  metrics: FunctionMetrics;
  /** True when not nested inside another function. */
  topLevel: boolean;
}

/** Function-like declarations that have a body. */
export function isFunctionWithBody(node: ts.Node): node is FunctionNode {
  switch (node.kind) {
    case ts.SyntaxKind.FunctionDeclaration:
    case ts.SyntaxKind.MethodDeclaration:
    case ts.SyntaxKind.Constructor:
    case ts.SyntaxKind.GetAccessor:
    case ts.SyntaxKind.SetAccessor:
    case ts.SyntaxKind.FunctionExpression:
    case ts.SyntaxKind.ArrowFunction:
      return (node as FunctionNode).body !== undefined;
    default:
      return false;
  }
}

/** The simple name a function can call itself by. */
export function functionName(fn: FunctionNode): string | undefined {
  if (fn.name && (ts.isIdentifier(fn.name) || ts.isPrivateIdentifier(fn.name))) {
    return fn.name.text;
  }

  const parent = fn.parent;

  if (ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) {
    return parent.name.text;
  }

  return undefined;
}

/** The class or the variable of the object literal a function is a member of. */
function ownerName(fn: FunctionNode): string | undefined {
  const { parent } = fn;

  if (ts.isClassLike(parent)) {
    return parent.name?.text ?? "<class>";
  }

  const holder = ts.isObjectLiteralExpression(parent) ? parent.parent : undefined;

  return holder && ts.isVariableDeclaration(holder) && ts.isIdentifier(holder.name) ? holder.name.text : undefined;
}

/** The name a function expression gets from what it is assigned to. */
function assignedName(fn: FunctionNode, sf: ts.SourceFile): string {
  const { parent } = fn;

  if (ts.isVariableDeclaration(parent) || ts.isPropertyAssignment(parent) || ts.isPropertyDeclaration(parent)) {
    return parent.name.getText(sf);
  }

  return ts.isBinaryExpression(parent) && parent.right === fn ? parent.left.getText(sf) : "<anonymous>";
}

function ownName(fn: FunctionNode, sf: ts.SourceFile): string {
  if (ts.isConstructorDeclaration(fn)) {
    return "constructor";
  }

  const name = fn.name?.getText(sf) ?? assignedName(fn, sf);

  if (ts.isGetAccessorDeclaration(fn)) {
    return `get ${name}`;
  }

  return ts.isSetAccessorDeclaration(fn) ? `set ${name}` : name;
}

/** The name shown for a function: `Class.method`, `object.method` or its own name. */
export function displayName(fn: FunctionNode, sf: ts.SourceFile): string {
  const owner = ownerName(fn);
  const own = ownName(fn, sf);

  return owner ? `${owner}.${own}` : own;
}

export function functionKind(fn: FunctionNode): FunctionMetrics["kind"] {
  switch (fn.kind) {
    case ts.SyntaxKind.MethodDeclaration:
      return "method";
    case ts.SyntaxKind.Constructor:
      return "constructor";
    case ts.SyntaxKind.GetAccessor:
    case ts.SyntaxKind.SetAccessor:
      return "accessor";
    case ts.SyntaxKind.FunctionDeclaration:
      return ts.isSourceFile(fn.parent) || ts.isModuleBlock(fn.parent) ? "function" : "local-function";
    default:
      return "lambda";
  }
}
