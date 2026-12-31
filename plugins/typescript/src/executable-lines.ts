import ts from "typescript";
import type { LineIndex } from "@qualis/plugin-api";

/** `class A extends B<T>`: the heritage expression is evaluated at run time. */
const isBaseClass = (node: ts.TypeNode) =>
  ts.isExpressionWithTypeArguments(node) &&
  ts.isHeritageClause(node.parent) &&
  node.parent.token === ts.SyntaxKind.ExtendsKeyword &&
  ts.isClassLike(node.parent.parent);

const isTypeDeclaration = (node: ts.Node) =>
  ts.isInterfaceDeclaration(node) ||
  ts.isTypeAliasDeclaration(node) ||
  ts.isTypeParameterDeclaration(node) ||
  ts.isIndexSignatureDeclaration(node);

/** Whether a node is marked `declare`, or is an abstract member: it has no body (an abstract class is a class). */
function isAmbient(node: ts.Node): boolean {
  const modifiers = ts.canHaveModifiers(node) ? (ts.getModifiers(node) ?? []) : [];

  return modifiers.some(
    ({ kind }) =>
      kind === ts.SyntaxKind.DeclareKeyword || (kind === ts.SyntaxKind.AbstractKeyword && !ts.isClassDeclaration(node)),
  );
}

const isOverload = (node: ts.Node) =>
  (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isConstructorDeclaration(node)) && !node.body;

/** True for a node that exists only for the type checker and is erased from the JavaScript output. */
function isTypeOnly(node: ts.Node): boolean {
  if (ts.isImportDeclaration(node)) {
    return node.importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword;
  }

  if (
    ts.isImportEqualsDeclaration(node) ||
    ts.isExportDeclaration(node) ||
    ts.isImportSpecifier(node) ||
    ts.isExportSpecifier(node)
  ) {
    return node.isTypeOnly;
  }

  if (ts.isTypeNode(node)) {
    return !isBaseClass(node);
  }

  return isTypeDeclaration(node) || isAmbient(node) || isOverload(node);
}

/**
 * Lines with code that runs: lines with at least one token outside type-only constructs (interfaces, type aliases,
 * annotations, `declare`, overload signatures, type-only imports and exports). A file of declarations only has none,
 * so it does not count as uncovered code when it is missing from the coverage reports.
 */
export function executableLines(sf: ts.SourceFile, leaves: ts.Node[], lines: LineIndex): number[] {
  const typeOnly = new Map<ts.Node, boolean>();
  const erased = (node: ts.Node): boolean => {
    let cached = typeOnly.get(node);

    if (cached === undefined) {
      cached = node !== sf && (isTypeOnly(node) || erased(node.parent));
      typeOnly.set(node, cached);
    }

    return cached;
  };
  const out = new Set<number>();

  for (const leaf of leaves) {
    if (!erased(leaf)) {
      out.add(lines.lineOf(leaf.getStart(sf)));
    }
  }

  return [...out].sort((a, b) => a - b);
}
