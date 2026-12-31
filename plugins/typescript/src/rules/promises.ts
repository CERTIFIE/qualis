import ts from "typescript";
import { skipParens } from "../syntax.js";
import { REF } from "../references.js";
import { LANGUAGES, type Rule } from "./context.js";
import { resolveImportedCallee, type ImportBinding } from "./imports.js";

function isPromiseLike(checker: ts.TypeChecker, node: ts.Expression): boolean {
  const type = checker.getTypeAtLocation(node);
  const types = type.isUnion() ? type.types : [type];

  return types.some((t) => {
    const then = t.getProperty("then");

    if (!then) {
      return false;
    }

    const thenType = checker.getTypeOfSymbolAtLocation(then, node);

    return thenType.getCallSignatures().length > 0;
  });
}

/** True when a promise expression is handled: `.catch()`, `.then(a, b)` or awaited/voided by the caller. */
function isHandledChain(expr: ts.Expression): boolean {
  const e = skipParens(expr);

  if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression)) {
    const method = e.expression.name.text;

    if (method === "catch") {
      return true;
    }

    if (method === "then" && e.arguments.length >= 2) {
      return true;
    }

    // `.finally()` passes the outcome through: the chain is handled when its receiver is.
    if (method === "finally") {
      return isHandledChain(e.expression.expression);
    }
  }

  return false;
}

/** Test-definition functions of node:test: their promise always fulfils, failures are reported by the runner. */
const NODE_TEST_FUNCTIONS = new Set(["test", "it", "describe", "suite"]);

function isNodeTestDefinition(call: ts.CallExpression, imports: Map<string, ImportBinding>): boolean {
  let callee = call.expression;

  // A variant of a definition, as in `describe.only(...)`.
  if (ts.isPropertyAccessExpression(callee) && ["skip", "only", "todo"].includes(callee.name.text)) {
    callee = callee.expression;
  }

  const binding = ts.isIdentifier(callee) ? imports.get(callee.text) : undefined;

  if (binding?.module === "test" && NODE_TEST_FUNCTIONS.has(binding.member)) {
    return true;
  }

  const member = resolveImportedCallee(callee, imports);

  return member?.module === "test" && NODE_TEST_FUNCTIONS.has(member.member);
}

export const noFloatingPromises: Rule = {
  definition: {
    id: "typescript:no-floating-promises",
    equivalents: { eslint: ["@typescript-eslint/no-floating-promises"] },
    name: "Promises should be awaited or have their rejection handled",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["async", "error-handling", "cwe-755", "type-aware"],
    enabledByDefault: true,
    effortMinutes: 10,
    description:
      "Reports expression statements that create a promise (according to the type checker) without `await`, `return`, `void`, a `.catch()` handler or a two-argument `.then()`.",
    rationale:
      "A promise whose rejection is never handled loses the error. MDN's guide on promises shows terminating chains with a `.catch()` handler; since Node.js 15 the default `--unhandled-rejections=throw` mode makes an unhandled rejection crash the process when no `unhandledRejection` listener is registered. Not handling the failure is Improper Handling of Exceptional Conditions (CWE-755).",
    exceptions:
      "Requires type information: the rule is skipped for files analysed without a TypeScript program. Use `void promise;` to mark an intentionally detached promise. Calls of `test()`, `it()`, `describe()` and `suite()` imported from `node:test` are not reported: the Node.js documentation states that their promise is fulfilled once the test completes and failures are reported by the test runner (subtests created with `t.test()` must still be awaited).",
    noncompliantExample:
      "declare const repository: { save(item: string): Promise<void> };\n\nasync function onSave(item: string) {\n  repository.save(item);\n}",
    compliantExample:
      "declare const repository: { save(item: string): Promise<void> };\n\nasync function onSave(item: string) {\n  await repository.save(item);\n}",
    references: [REF.mdnPromises, REF.nodeUnhandledRejections, REF.nodeTest, REF.cwe755],
  },
  visit(node, ctx) {
    if (!ctx.checker || !ts.isExpressionStatement(node)) {
      return;
    }

    const expr = skipParens(node.expression);

    if (ts.isVoidExpression(expr) || ts.isAwaitExpression(expr)) {
      return;
    }

    if (
      ts.isBinaryExpression(expr) &&
      expr.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
      expr.operatorToken.kind <= ts.SyntaxKind.LastAssignment
    ) {
      return;
    }

    if (!ts.isCallExpression(expr) && !ts.isNewExpression(expr)) {
      return;
    }

    if (isHandledChain(expr)) {
      return;
    }

    if (ts.isCallExpression(expr) && isNodeTestDefinition(expr, ctx.imports)) {
      return;
    }

    if (isPromiseLike(ctx.checker, expr)) {
      ctx.report(expr, "Await this promise or handle its rejection with .catch().");
    }
  },
};
