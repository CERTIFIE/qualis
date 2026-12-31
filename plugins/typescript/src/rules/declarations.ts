import ts from "typescript";
import { REF } from "../references.js";
import { LANGUAGES, type Rule } from "./context.js";

/** TypeScript diagnostics produced by `noUnusedLocals`. */
const UNUSED_CODES = new Set([6133, 6138, 6192, 6196, 6198, 6199, 6205]);

export const unusedDeclaration: Rule = {
  definition: {
    id: "typescript:unused-declaration",
    equivalents: { eslint: ["no-unused-vars", "@typescript-eslint/no-unused-vars"] },
    name: "Unused local declarations and imports should be removed",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "minor",
    tags: ["unused", "cwe-563", "cwe-1164", "type-aware"],
    enabledByDefault: true,
    effortMinutes: 5,
    description:
      "Reports local variables, functions, imports, private members and type parameters that are declared but never read, as computed by the TypeScript compiler with `noUnusedLocals`.",
    rationale:
      "Unused declarations are irrelevant code (CWE-1164): they make readers look for a purpose that does not exist and may hide a bug where the wrong variable is used. A value that is assigned and never read is Assignment to Variable without Use (CWE-563). The TypeScript `noUnusedLocals` option exists to report them.",
    exceptions:
      "Requires type information. Parameters are not reported. Names starting with an underscore are ignored by the compiler for destructuring.",
    noncompliantExample:
      'import { readFile, writeFile } from "node:fs/promises";\nexport const load = (p) => readFile(p);',
    compliantExample: 'import { readFile } from "node:fs/promises";\nexport const load = (p) => readFile(p);',
    references: [REF.tsNoUnusedLocals, REF.cwe563, REF.cwe1164],
  },
  check(ctx) {
    for (const d of ctx.semanticDiagnostics) {
      if (!UNUSED_CODES.has(d.code) || d.start === undefined || d.length === undefined) {
        continue;
      }

      ctx.report(ctx.lines.range(d.start, d.start + d.length), ts.flattenDiagnosticMessageText(d.messageText, " "));
    }
  },
};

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
  ts.SyntaxKind.ImportEqualsDeclaration,
]);

/** The text of a `@deprecated` tag, empty when it says nothing more; undefined without the tag. */
function deprecationIn(tags: readonly ts.JSDocTagInfo[] | undefined): string | undefined {
  const tag = tags?.find((t) => t.name === "deprecated");

  return tag && ts.displayPartsToString(tag.text);
}

/** The call or `new` expression of the function or member an identifier names. */
function callOf(node: ts.Identifier): ts.CallExpression | ts.NewExpression | undefined {
  const callee = ts.isPropertyAccessExpression(node.parent) && node.parent.name === node ? node.parent : node;
  const call = callee.parent;

  return (ts.isCallExpression(call) || ts.isNewExpression(call)) && call.expression === callee ? call : undefined;
}

function deprecationOf(checker: ts.TypeChecker, node: ts.Identifier): string | undefined {
  let symbol = checker.getSymbolAtLocation(node);

  if (!symbol) {
    return undefined;
  }

  if (symbol.flags & ts.SymbolFlags.Alias) {
    symbol = checker.getAliasedSymbol(symbol);
  }

  // Overloaded calls: look at the resolved signature.
  const call = callOf(node);
  const ofSignature = call && deprecationIn(checker.getResolvedSignature(call)?.getJsDocTags());

  if (ofSignature !== undefined) {
    return ofSignature;
  }

  const isOverloaded = call !== undefined && (symbol.declarations?.length ?? 0) > 1;

  return isOverloaded ? undefined : deprecationIn(symbol.getJsDocTags(checker));
}

export const deprecatedApi: Rule = {
  definition: {
    id: "typescript:deprecated-api",
    equivalents: { eslint: ["@typescript-eslint/no-deprecated"] },
    name: "Deprecated APIs should not be used",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "minor",
    tags: ["obsolete", "type-aware"],
    enabledByDefault: true,
    effortMinutes: 15,
    description:
      "Reports references to functions, classes, members and variables whose declaration carries a JSDoc `@deprecated` tag.",
    rationale:
      "The `@deprecated` tag (TypeScript JSDoc reference) tells consumers that an API is scheduled for removal or has a better replacement. Code that keeps using it will break or miss fixes when the dependency is upgraded.",
    exceptions: "Requires type information. Declarations themselves and imports are not reported, only uses.",
    noncompliantExample:
      '/** @deprecated Use fetchUser instead. */\ndeclare function getUser(id: string): object;\ndeclare function fetchUser(id: string): object;\n\ngetUser("42");',
    compliantExample:
      '/** @deprecated Use fetchUser instead. */\ndeclare function getUser(id: string): object;\ndeclare function fetchUser(id: string): object;\n\nfetchUser("42");',
    references: [REF.tsDeprecated],
  },
  visit(node, ctx) {
    if (!ctx.checker || !ts.isIdentifier(node)) {
      return;
    }

    const parent = node.parent;

    // Skip declarations and import specifiers.
    if (
      (DECLARATION_KINDS.has(parent.kind) && (parent as ts.NamedDeclaration).name === node) ||
      ts.isImportSpecifier(parent) ||
      ts.isImportClause(parent) ||
      ts.isNamespaceImport(parent) ||
      ts.isExportSpecifier(parent)
    ) {
      return;
    }

    const reason = deprecationOf(ctx.checker, node);

    if (reason !== undefined) {
      const ending = reason ? `: ${reason}` : ".";

      ctx.report(node, `"${node.text}" is deprecated${ending}`);
    }
  },
};
