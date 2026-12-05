// Maintainability rule about deprecated APIs.
import ts from "typescript";
import { REF } from "../references.js";
import { LANGUAGES, type Rule } from "./context.js";

/** Nodes whose `name` identifier declares rather than uses a symbol. */
const DECLARATION_KINDS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.VariableDeclaration,
  ts.SyntaxKind.FunctionDeclaration,
  ts.SyntaxKind.FunctionExpression,
  ts.SyntaxKind.ClassDeclaration,
  ts.SyntaxKind.ClassExpression,
  ts.SyntaxKind.InterfaceDeclaration,
  ts.SyntaxKind.TypeAliasDeclaration,
  ts.SyntaxKind.EnumDeclaration,
  ts.SyntaxKind.EnumMember,
  ts.SyntaxKind.ModuleDeclaration,
  ts.SyntaxKind.MethodDeclaration,
  ts.SyntaxKind.MethodSignature,
  ts.SyntaxKind.PropertyDeclaration,
  ts.SyntaxKind.PropertySignature,
  ts.SyntaxKind.PropertyAssignment,
  ts.SyntaxKind.Parameter,
  ts.SyntaxKind.TypeParameter,
  ts.SyntaxKind.GetAccessor,
  ts.SyntaxKind.SetAccessor,
  ts.SyntaxKind.BindingElement,
]);

function deprecationOf(checker: ts.TypeChecker, node: ts.Identifier): string | undefined {
  let symbol = checker.getSymbolAtLocation(node);

  if (!symbol) {
    return undefined;
  }

  if (symbol.flags & ts.SymbolFlags.Alias) {
    symbol = checker.getAliasedSymbol(symbol);
  }

  // Overloaded calls: look at the resolved signature.
  const parent = node.parent;
  const call = ts.isCallExpression(parent) || ts.isNewExpression(parent) ? parent : ts.isPropertyAccessExpression(parent) && parent.name === node && (ts.isCallExpression(parent.parent) || ts.isNewExpression(parent.parent)) ? parent.parent : undefined;

  if (call && (ts.isCallExpression(call) || ts.isNewExpression(call)) && (call.expression === node || call.expression === parent)) {
    const signature = checker.getResolvedSignature(call);
    const tag = signature?.getJsDocTags().find((t) => t.name === "deprecated");

    if (tag) {
      return ts.displayPartsToString(tag.text) || "";
    }

    if (symbol.declarations && symbol.declarations.length > 1) {
      return undefined;
    }
  }

  const tag = symbol.getJsDocTags(checker).find((t) => t.name === "deprecated");

  return tag ? ts.displayPartsToString(tag.text) || "" : undefined;
}

export const deprecatedApi: Rule = {
  definition: {
    id: "typescript:deprecated-api",
    name: "Deprecated APIs should not be used",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "minor",
    tags: ["obsolete", "type-aware"],
    enabledByDefault: true,
    effortMinutes: 15,
    description: "Reports references to functions, classes, members and variables whose declaration carries a JSDoc `@deprecated` tag.",
    rationale:
      "The `@deprecated` tag (TypeScript JSDoc reference) tells consumers that an API is scheduled for removal or has a better replacement. Code that keeps using it will break or miss fixes when the dependency is upgraded.",
    exceptions: "Requires type information. Declarations themselves and imports are not reported, only uses.",
    noncompliantExample: "/** @deprecated Use fetchUser instead. */\ndeclare function getUser(id: string): object;\ndeclare function fetchUser(id: string): object;\n\ngetUser(\"42\");",
    compliantExample: "/** @deprecated Use fetchUser instead. */\ndeclare function getUser(id: string): object;\ndeclare function fetchUser(id: string): object;\n\nfetchUser(\"42\");",
    references: [REF.tsDeprecated],
  },
  visit(node, ctx) {
    if (!ctx.checker || !ts.isIdentifier(node)) {
      return;
    }

    const parent = node.parent;

    if (!parent) {
      return;
    }

    // Skip declarations and import specifiers.
    if ((DECLARATION_KINDS.has(parent.kind) && (parent as ts.NamedDeclaration).name === node) || ts.isImportSpecifier(parent) || ts.isImportClause(parent) || ts.isNamespaceImport(parent) || ts.isExportSpecifier(parent)) {
      return;
    }

    const reason = deprecationOf(ctx.checker, node);

    if (reason !== undefined) {
      ctx.report(node, `"${node.text}" is deprecated${reason ? `: ${reason}` : "."}`);
    }
  },
};
