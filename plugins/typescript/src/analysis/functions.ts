// Function nodes and comments: the shapes shared by the metric modules.
import ts from "typescript";
import { type CommentInfo, type FunctionMetrics } from "@qualis/plugin-api";

export interface Comment extends CommentInfo {
  pos: number;
  end: number;
  kind: ts.CommentKind;
}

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
